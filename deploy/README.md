# Homepage releases

After a verified PR merges into main, CI publishes `ghcr.io/brporter/bryanporter` with the merge SHA and `latest` tags. Use the digest in the workflow summary for a reproducible release.

Use Node 24 for unit tests.

```sh
node --test --experimental-test-coverage --test-coverage-include='assets/js/*.js' --test-coverage-lines=100
docker build -t homepage .
docker run --rm -p 127.0.0.1:8080:80 homepage
```

Verify the homepage, static assets and missing-page response.
