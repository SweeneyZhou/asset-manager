package com.assetmanager.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.assetmanager.dto.HealthDetailResponse;
import com.assetmanager.dto.HealthResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class HealthControllerTest {

    private static final String APPLICATION_NAME = "asset-manager-backend";
    private static final String VERSION = "0.1.0";

    @Test
    void defaultProfileReturnsCompactResponse() {
        DataSource dataSource = mock(DataSource.class);
        HealthController controller = new HealthController(
                APPLICATION_NAME, false, VERSION, "", new MockEnvironment(), dataSource);

        Object response = controller.health();

        assertThat(response).isInstanceOf(HealthResponse.class);
        HealthResponse compact = (HealthResponse) response;
        assertThat(compact.status()).isEqualTo("UP");
        assertThat(compact.service()).isEqualTo(APPLICATION_NAME);
        assertThat(compact.serverTime()).isBeforeOrEqualTo(OffsetDateTime.now());
        // 精简分支不探测数据库
        verifyNoInteractions(dataSource);
    }

    @Test
    void defaultProfileEndpointHasNoDetailFields() throws Exception {
        MockMvc mockMvc = MockMvcBuilders
                .standaloneSetup(new HealthController(
                        APPLICATION_NAME, false, VERSION, "", new MockEnvironment(), mock(DataSource.class)))
                .build();

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.service").value(APPLICATION_NAME))
                .andExpect(jsonPath("$.statusText").doesNotExist())
                .andExpect(jsonPath("$.database").doesNotExist());
    }

    @Test
    void devProfileReturnsChineseDetails() throws Exception {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("dev");

        DataSource dataSource = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        DatabaseMetaData metadata = mock(DatabaseMetaData.class);
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.isValid(2)).thenReturn(true);
        when(connection.getMetaData()).thenReturn(metadata);
        when(metadata.getDatabaseProductName()).thenReturn("PostgreSQL");

        HealthController controller = new HealthController(APPLICATION_NAME, true, VERSION, "", environment, dataSource);
        Object response = controller.health();

        assertThat(response).isInstanceOf(HealthDetailResponse.class);
        HealthDetailResponse detail = (HealthDetailResponse) response;
        assertThat(detail.status()).isEqualTo("UP");
        assertThat(detail.statusText()).isEqualTo("正常");
        assertThat(detail.serviceName()).isEqualTo("个人资产管理系统");
        assertThat(detail.version()).isEqualTo(VERSION);
        assertThat(detail.profile()).isEqualTo("dev");
        assertThat(detail.profileText()).isEqualTo("开发环境");
        assertThat(detail.timestamp()).isBeforeOrEqualTo(OffsetDateTime.now());
        assertThat(detail.uptime()).startsWith("运行 ").endsWith("秒");
        assertThat(detail.database().status()).isEqualTo("UP");
        assertThat(detail.database().statusText()).isEqualTo("连接正常");
        assertThat(detail.database().product()).isEqualTo("PostgreSQL");
        assertThat(detail.database().responseTimeMs()).isGreaterThanOrEqualTo(0L);
        assertThat(detail.jvm().usedMemory()).startsWith("已用 ").endsWith(" MB");
        assertThat(detail.jvm().maxMemory()).startsWith("最大 ").endsWith(" MB");
    }

    @Test
    void devProfileEndpointReturnsDetailJson() throws Exception {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("dev");

        DataSource dataSource = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        DatabaseMetaData metadata = mock(DatabaseMetaData.class);
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.isValid(2)).thenReturn(true);
        when(connection.getMetaData()).thenReturn(metadata);
        when(metadata.getDatabaseProductName()).thenReturn("PostgreSQL");

        MockMvc mockMvc = MockMvcBuilders
                .standaloneSetup(new HealthController(APPLICATION_NAME, true, VERSION, "", environment, dataSource))
                .build();

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.statusText").value("正常"))
                .andExpect(jsonPath("$.serviceName").value("个人资产管理系统"))
                .andExpect(jsonPath("$.profileText").value("开发环境"))
                .andExpect(jsonPath("$.database.product").value("PostgreSQL"))
                .andExpect(jsonPath("$.jvm.usedMemory").value(org.hamcrest.Matchers.startsWith("已用 ")));
    }

    @Test
    void devProfileMarksDatabaseFailureWithoutLeakingSecrets() throws Exception {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("dev");

        DataSource dataSource = mock(DataSource.class);
        when(dataSource.getConnection()).thenThrow(new SQLException(
                "jdbc:postgresql://db:5432/asset_manager?user=asset_manager&password=top-secret"));

        HealthController controller = new HealthController(APPLICATION_NAME, true, VERSION, "", environment, dataSource);
        HealthDetailResponse detail = (HealthDetailResponse) controller.health();

        assertThat(detail.status()).isEqualTo("DEGRADED");
        assertThat(detail.statusText()).isEqualTo("部分异常");
        assertThat(detail.database().status()).isEqualTo("DOWN");
        assertThat(detail.database().statusText()).isEqualTo("连接异常");
        assertThat(detail.database().product()).isEqualTo("未知");

        String json = new ObjectMapper().registerModule(new JavaTimeModule()).writeValueAsString(detail);
        assertThat(json).doesNotContain("top-secret", "jdbc:postgresql", "user=", "password=");
    }

    @Test
    void configuredEnvironmentNameIsUsedAsProfileText() throws Exception {
        // 不启用 dev profile，仅通过 app.environment.name 指定环境名称
        MockEnvironment environment = new MockEnvironment();

        DataSource dataSource = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        DatabaseMetaData metadata = mock(DatabaseMetaData.class);
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.isValid(2)).thenReturn(true);
        when(connection.getMetaData()).thenReturn(metadata);
        when(metadata.getDatabaseProductName()).thenReturn("PostgreSQL");

        HealthController controller = new HealthController(
                APPLICATION_NAME, true, VERSION, "开发环境", environment, dataSource);
        HealthDetailResponse detail = (HealthDetailResponse) controller.health();

        assertThat(detail.profile()).isEqualTo("default");
        assertThat(detail.profileText()).isEqualTo("开发环境");
        assertThat(detail.status()).isEqualTo("UP");
        assertThat(detail.statusText()).isEqualTo("正常");
        assertThat(detail.serviceName()).isEqualTo("个人资产管理系统");
        assertThat(detail.uptime()).startsWith("运行 ").endsWith("秒");
        assertThat(detail.database().statusText()).isEqualTo("连接正常");
        assertThat(detail.database().product()).isEqualTo("PostgreSQL");
        assertThat(detail.jvm().usedMemory()).startsWith("已用 ").endsWith(" MB");
    }
}
