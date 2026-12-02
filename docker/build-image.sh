#!/usr/bin/env bash
# Builds the Universel Showcase image (docker/Dockerfile).
#
#   docker/build-image.sh                  this machine's platform, tests run; tagged universel-showcase:latest
#   SKIP_TESTS=1 docker/build-image.sh     no tests
#   PUSH=1 docker/build-image.sh           for linux/amd64 and linux/arm64, pushed to Docker Hub as
#                                          lamerexter/universel-showcase:latest and :<version> (docker login first)
#   IMAGE=my/showcase VERSION=0.2.0 PUSH=1 docker/build-image.sh
#
# Needs Java 21, Maven and Node on the host, Universel installed in the local Maven repository (mvn install in its
# checkout), and Universel's checkout beside this one for its docs (or UNIVERSEL_DIR=/path/to/universel).
set -euo pipefail
cd "$(dirname "$0")/.."

UNIVERSEL_DIR="${UNIVERSEL_DIR:-$(cd .. && pwd)/universel}"
[ -d "$UNIVERSEL_DIR/docs" ] || { echo "no Universel docs at $UNIVERSEL_DIR/docs (set UNIVERSEL_DIR)" >&2; exit 1; }

MAVEN_ARGS=(-q "-Duniversel.dir=$UNIVERSEL_DIR")
[ "${SKIP_TESTS:-}" = "1" ] && MAVEN_ARGS+=(-DskipTests)
./mvnw "${MAVEN_ARGS[@]}" clean install

rm -rf service/target/extracted
java -Djarmode=tools -jar service/target/universel-showcase-service-0.0.1-SNAPSHOT.jar extract --destination service/target/extracted

(cd webapp && npm ci --no-audit --no-fund && if [ "${SKIP_TESTS:-}" != "1" ]; then npm test; fi && npm run build)

if [ "${PUSH:-}" = "1" ]; then
  IMAGE="${IMAGE:-lamerexter/universel-showcase}"
  VERSION="${VERSION:-$(sed -n 's:.*"version": "\(.*\)".*:\1:p' webapp/package.json | head -1)}"
  PLATFORMS="${PLATFORMS:-linux/amd64,linux/arm64}"
  docker buildx build -f docker/Dockerfile --platform "$PLATFORMS" -t "$IMAGE:latest" -t "$IMAGE:$VERSION" --push .
  echo "pushed $IMAGE:latest and $IMAGE:$VERSION for $PLATFORMS"
else
  IMAGE="${IMAGE:-universel-showcase:latest}"
  docker build -f docker/Dockerfile -t "$IMAGE" .
  echo "built $IMAGE: docker run --rm -p 127.0.0.1:8080:8080 $IMAGE"
fi
