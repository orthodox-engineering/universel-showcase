package org.orthodox.universel.showcase.service;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

/** The Universel Showcase service: the web app, the API and the workers (docs/design.md). */
@SpringBootApplication
@EnableConfigurationProperties(ShowcaseProperties.class)
public class ShowcaseApplication {
    public static void main(final String[] args) {
        SpringApplication.run(ShowcaseApplication.class, args);
    }
}
