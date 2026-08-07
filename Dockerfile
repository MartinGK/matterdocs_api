# syntax=docker/dockerfile:1

# Single-stage image used for local development via docker-compose.
# For a production build, add a multi-stage build that installs gems in a
# "build" stage and copies only the compiled bundle + app code into a slim
# runtime stage (see README "Production improvements" for the full plan).

ARG RUBY_VERSION=3.4.7
FROM docker.io/library/ruby:$RUBY_VERSION-slim

WORKDIR /rails

# build-essential/libpq-dev: compile pg and other native gems
# postgresql-client: psql for debugging / rails db commands
# libvips: Active Storage image analysis
RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y \
      build-essential \
      git \
      libpq-dev \
      libvips \
      postgresql-client \
      curl && \
    rm -rf /var/lib/apt/lists /var/cache/apt/archives

COPY Gemfile Gemfile.lock ./
RUN bundle install

COPY . .

RUN chmod +x bin/docker-entrypoint

ENTRYPOINT ["/rails/bin/docker-entrypoint"]

EXPOSE 3000
CMD ["./bin/rails", "server", "-b", "0.0.0.0"]
