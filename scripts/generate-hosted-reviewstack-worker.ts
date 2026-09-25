import {runHostedGeneration} from '../src/server/hosted-agents/worker'

const taskId = process.argv[2]
if (!taskId || !/^[A-Za-z0-9_.:-]{1,128}$/.test(taskId)) process.exitCode = 2
else runHostedGeneration(taskId).catch(() => {
  process.exitCode = 1
})
