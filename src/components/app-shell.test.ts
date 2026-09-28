import {describe, expect, it} from 'vitest'

import {parseRepositoryPath} from '@/lib/repository-path'

describe('parseRepositoryPath', () => {
  it('keeps repository directory context on pull request list and workspace routes', () => {
    expect(parseRepositoryPath('/onnxruntime/onnxruntime-qnn/pulls')).toEqual({
      owner: 'onnxruntime',
      repository: 'onnxruntime-qnn',
      number: undefined,
    })
    expect(
      parseRepositoryPath(
        '/onnxruntime/onnxruntime-qnn/pulls/608/rounds/5bdf184/stack/stack-1',
      ),
    ).toEqual({
      owner: 'onnxruntime',
      repository: 'onnxruntime-qnn',
      number: '608',
    })
  })

  it('does not invent repository context outside repository routes', () => {
    expect(parseRepositoryPath('/repositories')).toBeNull()
    expect(parseRepositoryPath('/tasks/task-1')).toBeNull()
  })
})
