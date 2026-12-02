# The Universel Showcase: one image, to run on your own machine (docs/design.md, D2 and D3).
#
# Built from what docker/build-image.sh prepares on the host: the service in Spring Boot's extracted layout, the
# workers' classpath (Universel and the worker), and the built web app. Everything in it is Java bytecode and web
# files, so the same build serves every platform the base image has (linux/amd64 and linux/arm64), with no steps run
# inside the image. Scripts run with no restrictions, so publish the port on the loopback address only:
#
#   docker run --rm -p 127.0.0.1:8080:8080 lamerexter/universel-showcase
FROM eclipse-temurin:21-jre

LABEL org.opencontainers.image.title="Universel Showcase" \
      org.opencontainers.image.description="Try the Universel language on your own machine: run scripts and see their results, laid out by type, and their errors, marked where they are." \
      org.opencontainers.image.source="https://github.com/orthodox-engineering/universel-showcase" \
      org.opencontainers.image.url="https://hub.docker.com/r/lamerexter/universel-showcase" \
      org.opencontainers.image.vendor="Orthodox Group Limited" \
      org.opencontainers.image.licenses="LicenseRef-Proprietary"

# The application, read-only to the user it runs as.
COPY service/target/extracted/lib/ /app/lib/
COPY service/target/extracted/*.jar /app/
COPY worker/target/worker/lib/ /app/worker/
COPY webapp/dist/ /app/web/
# Where workers start, and where a script's relative files land: the one place the user can write.
COPY --chown=10001:10001 docker/work/ /work/

# The service listens on every interface inside the container; the host decides what reaches it.
ENV SERVER_PORT=8080 \
    SERVER_ADDRESS=0.0.0.0 \
    SHOWCASE_WEB_DIR=/app/web \
    SHOWCASE_WORKER_CLASSPATH="/app/worker/*" \
    HOME=/work \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=40 -XX:+ExitOnOutOfMemoryError"

# A user of its own, not root.
USER 10001:10001
EXPOSE 8080
WORKDIR /work
ENTRYPOINT ["java", "-jar", "/app/universel-showcase-service-0.0.1-SNAPSHOT.jar"]
