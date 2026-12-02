<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/lockup-on-dark.png">
  <img alt="universel" src="docs/brand/lockup-on-light.png" width="360">
</picture>

# Universel Showcase

Universel is an enterprise-grade language, starting on the JVM: navigate, query and transform any data (objects,
maps, JSON, XML, CSV, YAML, files) with expressions that compile to JVM bytecode, and write whole programs in it too.
It is going open source soon.

> **Universel is in its feedback stage, and all feedback is welcome:**
> [open an issue](https://github.com/orthodox-engineering/universel-showcase/issues). It will shortly be available for
> use in your own applications.

The showcase is where to try it. Type a script, run it, and see its result laid out by type (a value, a list, a map
as a table, a `select`'s rows as a table), or its errors marked on the lines and columns of the script. Every example
in Universel's cheat sheet, user guide, reference guide and specification is there to load and run as a starting
point.

![The Universel Showcase](docs/brand/showcase.png)

## Run it

All you need is [Docker](https://docs.docker.com/get-started/get-docker/).

```shell
docker run --rm -p 127.0.0.1:8080:8080 lamerexter/universel-showcase
```

The image is on Docker Hub as [lamerexter/universel-showcase](https://hub.docker.com/r/lamerexter/universel-showcase);
the source is here, [orthodox-engineering/universel-showcase](https://github.com/orthodox-engineering/universel-showcase);
and the website is at <https://orthodox-engineering.github.io/universel-showcase/>.

Then open <http://localhost:8080>. Stop it with Ctrl+C. The image is built for Intel and AMD machines (`linux/amd64`)
and for Apple silicon and other ARM machines (`linux/arm64`); Docker picks the right one.

* Each example has its own address (`#/guide/05-collections/12`), and the scratch pad (`#/scratch`) keeps your own
  script in your browser. Ctrl+Enter runs the script.
* Another port: `-p 127.0.0.1:9090:8080`, then open <http://localhost:9090>.
* Settings, as environment variables (`-e SHOWCASE_TIMEOUT_MS=10000`):

| Variable | Default | |
|---|---|---|
| `SHOWCASE_WORKERS` | 2 | scripts run at once |
| `SHOWCASE_TIMEOUT_MS` | 5000 | how long a script may run before it is stopped |
| `SHOWCASE_MAX_TIMEOUT_MS` | 60000 | the longest a request may ask for |
| `SHOWCASE_WORKER_JVM_OPTIONS` | `-Xmx512m,-Xss4m,-XX:+UseSerialGC` | the workers' JVM options |

> **Run it on your own machine.** Scripts run with no restrictions: like any program you run, they can use files,
> run programs and reach the network, inside the container. Keep the port on `127.0.0.1` as above, and don't host
> the showcase publicly. Universel will be able to restrict what a script may use; until then, the showcase is for
> running locally.

## How it is made

| Module | |
|---|---|
| `catalogue` | Universel's documentation examples, read into `catalogue.json` when the showcase is built |
| `worker` | runs scripts in its own JVM: typed result trees, compilation messages with their positions, runtime errors |
| `service` | Spring Boot: the API, the web app, and a pool of workers, stopped and replaced when a script runs too long |
| `webapp` | React, MUI and CodeMirror, in Universel's brand |
| `docker` | the image |
| `website` | a one-page introduction to Universel ([website/README.md](website/README.md)) |

Building the image from source needs Universel itself (Java 21, Maven, Node and Docker, with a Universel checkout
beside this one), so until Universel is published the image above is the way to run the showcase.

```shell
docker/build-image.sh                    # tests, then the image universel-showcase:latest
SKIP_TESTS=1 docker/build-image.sh
PUSH=1 docker/build-image.sh             # for amd64 and arm64, pushed as lamerexter/universel-showcase (docker login first)
UNIVERSEL_DIR=/path/to/universel docker/build-image.sh
```

For development: `./mvnw install`, then run the service
(`cd service && java -jar target/universel-showcase-service-0.0.1-SNAPSHOT.jar`, on 127.0.0.1:8080) and the web app
(`cd webapp && npm install && npm run dev`, on localhost:5177, sending `/api` to 8080).

* [Design](docs/design.md)
* [Roadmap](docs/roadmap.md)
* [Brand](docs/brand.md)

## Copyright

Copyright © 2026 Orthodox Group Limited. All rights reserved. No part of this repository, its images or its website
may be copied or reproduced without the express written consent of Orthodox Group Limited. See [LICENSE](LICENSE).
