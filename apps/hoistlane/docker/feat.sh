


# BUILDER=$(docker buildx create --use)

# docker buildx build --platform linux/amd64,linux/arm64 --pull --rm -t "ghcr.io/sohangpurh53/hoistlane:feature" -f 'Dockerfile' --push .

docker build --platform linux/amd64 --pull --rm -t "ghcr.io/sohangpurh53/hoistlane:feature" -f 'Dockerfile' .

# docker  build --platform linux/amd64 --pull --rm -t "ghcr.io/sohangpurh53/hoistlane:feature" -f 'Dockerfile' .
