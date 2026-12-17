---
tag: ci-cd
author: jay-flowers
category: gotcha
created_at: 2026-11-30T19:43:29Z
identity: ci-cd-20261130T194329-jay-flowers
tier: draft
as_of: "reading-stone@8f4092514dfe37ec3aa1480760ccdd2fe8b67c99"
---

GitHub Actions upload-artifact strips the common parent directory of uploaded paths, so a job that uploads `$RUNNER_TEMP/gaze-artifact/coverage/coverage-final.json` produces an artifact containing `coverage/coverage-final.json`, not the absolute path. A downstream download-artifact to the workspace root then yields `./coverage/coverage-final.json`. To keep a `coverage/` prefix when sharing vitest output between jobs, stage the file under `$RUNNER_TEMP/<staging>/coverage/` before upload and download to `.`; add a `test -s coverage/coverage-final.json` guard so a layout drift fails loudly instead of silently reporting 0% coverage.
