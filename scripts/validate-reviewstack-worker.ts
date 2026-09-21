import {runValidationAttempt} from '../src/server/reviewstack/validation-service'

const attemptId = process.argv[2]
if (!attemptId || !/^[a-f0-9]{32}$/.test(attemptId)) process.exitCode = 2
else runValidationAttempt(attemptId).catch(() => {
  process.exitCode = 1
})
