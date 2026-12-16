package com.assetmanager.config;

import com.assetmanager.common.MoneyTime;
import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 序列化约定：
 * <ul>
 *   <li>金额一律输出字符串（两位小数），避免 JavaScript 浮点精度问题（R-01、R-05）；</li>
 *   <li>时间统一换算成 Asia/Shanghai 输出（+08:00），前端可直接截取日期与时刻。</li>
 * </ul>
 */
@Configuration
public class JacksonConfig {

    private static final DateTimeFormatter TIMESTAMP_FORMAT =
            DateTimeFormatter.ISO_OFFSET_DATE_TIME.withZone(MoneyTime.ZONE);

    @Bean
    public Jackson2ObjectMapperBuilderCustomizer moneyAndTimeCustomizer() {
        return builder -> {
            builder.serializerByType(BigDecimal.class, ToStringSerializer.instance);
            builder.serializerByType(OffsetDateTime.class, new ShanghaiOffsetDateTimeSerializer());
        };
    }

    /** 数据库返回的 timestamptz 是 UTC 偏移，统一按上海时区输出，避免前端日期错位。 */
    static class ShanghaiOffsetDateTimeSerializer extends JsonSerializer<OffsetDateTime> {
        @Override
        public void serialize(OffsetDateTime value, JsonGenerator generator, SerializerProvider serializers)
                throws IOException {
            generator.writeString(TIMESTAMP_FORMAT.format(value));
        }
    }
}
