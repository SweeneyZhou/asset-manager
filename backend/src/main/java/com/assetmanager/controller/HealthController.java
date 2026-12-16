package com.assetmanager.controller;

import com.assetmanager.dto.HealthDetailResponse;
import com.assetmanager.dto.HealthResponse;
import java.lang.management.ManagementFactory;
import java.lang.management.RuntimeMXBean;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.Arrays;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 存活探针：不依赖数据库，供前端与容器快速判断服务进程是否可用。
 * 开发环境（app.health.detailed=true）额外返回数据库与 JVM 的中文详情。
 */
@RestController
@RequestMapping("/api")
public class HealthController {

    private static final Logger log = LoggerFactory.getLogger(HealthController.class);

    private static final String SERVICE_NAME = "个人资产管理系统";
    private static final String DATABASE_OK_TEXT = "连接正常";
    private static final String DATABASE_FAIL_TEXT = "连接异常";
    private static final String UNKNOWN = "未知";
    private static final int VALID_TIMEOUT_SECONDS = 2;

    private final String applicationName;
    private final boolean detailed;
    private final String version;
    private final String environmentName;
    private final Environment environment;
    private final DataSource dataSource;
    private final RuntimeMXBean runtimeMXBean;

    // 类里另有一个包级构造器供测试注入 RuntimeMXBean，这里显式标注由 Spring 选择
    @Autowired
    public HealthController(
            @Value("${spring.application.name:asset-manager-backend}") String applicationName,
            @Value("${app.health.detailed:false}") boolean detailed,
            @Value("${app.version:0.1.0}") String version,
            @Value("${app.environment.name:}") String environmentName,
            Environment environment,
            DataSource dataSource
    ) {
        this(applicationName, detailed, version, environmentName, environment, dataSource, ManagementFactory.getRuntimeMXBean());
    }

    HealthController(
            String applicationName,
            boolean detailed,
            String version,
            String environmentName,
            Environment environment,
            DataSource dataSource,
            RuntimeMXBean runtimeMXBean
    ) {
        this.applicationName = applicationName;
        this.detailed = detailed;
        this.version = version;
        this.environmentName = environmentName;
        this.environment = environment;
        this.dataSource = dataSource;
        this.runtimeMXBean = runtimeMXBean;
    }

    @GetMapping("/health")
    public Object health() {
        if (!detailed) {
            return new HealthResponse("UP", applicationName, OffsetDateTime.now());
        }

        HealthDetailResponse.Database database = checkDatabase();
        boolean allUp = "UP".equals(database.status());
        return new HealthDetailResponse(
                allUp ? "UP" : "DEGRADED",
                allUp ? "正常" : "部分异常",
                SERVICE_NAME,
                version,
                activeProfile(),
                profileText(),
                OffsetDateTime.now(),
                formatUptime(runtimeMXBean.getUptime()),
                database,
                jvmHealth()
        );
    }

    private boolean isDev() {
        return Arrays.asList(environment.getActiveProfiles()).contains("dev");
    }

    private String activeProfile() {
        String[] profiles = environment.getActiveProfiles();
        return profiles.length > 0 ? profiles[0] : "default";
    }

    /**
     * 环境名称优先取 app.environment.name（如容器里的「开发环境」），未配置时回退到 profile 判断。
     */
    private String profileText() {
        if (environmentName != null && !environmentName.isBlank()) {
            return environmentName.trim();
        }
        return isDev() ? "开发环境" : "非开发环境";
    }

    /**
     * 只探测连接是否可用与数据库产品名；异常时仅记录类型，避免泄露连接串、用户名、密码。
     */
    private HealthDetailResponse.Database checkDatabase() {
        long startedAt = System.nanoTime();
        try (Connection connection = dataSource.getConnection()) {
            boolean valid = connection.isValid(VALID_TIMEOUT_SECONDS);
            String product = connection.getMetaData().getDatabaseProductName();
            long elapsedMs = elapsedMillis(startedAt);
            return new HealthDetailResponse.Database(
                    valid ? "UP" : "DOWN",
                    valid ? DATABASE_OK_TEXT : DATABASE_FAIL_TEXT,
                    product,
                    elapsedMs
            );
        } catch (SQLException | RuntimeException exception) {
            log.warn("健康检查数据库连接失败（{}）", exception.getClass().getSimpleName());
            return new HealthDetailResponse.Database("DOWN", DATABASE_FAIL_TEXT, UNKNOWN, elapsedMillis(startedAt));
        }
    }

    private static long elapsedMillis(long startedAt) {
        return (System.nanoTime() - startedAt) / 1_000_000L;
    }

    private HealthDetailResponse.Jvm jvmHealth() {
        Runtime runtime = Runtime.getRuntime();
        long used = runtime.totalMemory() - runtime.freeMemory();
        return new HealthDetailResponse.Jvm("已用 " + megabytes(used), "最大 " + megabytes(runtime.maxMemory()));
    }

    private static String megabytes(long bytes) {
        return Math.round(bytes / 1024.0 / 1024.0) + " MB";
    }

    private static String formatUptime(long millis) {
        long totalSeconds = Math.max(millis, 0) / 1000;
        long days = totalSeconds / 86400;
        long hours = (totalSeconds % 86400) / 3600;
        long minutes = (totalSeconds % 3600) / 60;
        long seconds = totalSeconds % 60;

        StringBuilder builder = new StringBuilder("运行 ");
        if (days > 0) {
            builder.append(days).append(" 天 ");
        }
        if (days > 0 || hours > 0) {
            builder.append(hours).append(" 小时 ");
        }
        if (days > 0 || hours > 0 || minutes > 0) {
            builder.append(minutes).append(" 分 ");
        }
        return builder.append(seconds).append(" 秒").toString();
    }
}
