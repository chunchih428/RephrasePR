import {test, expect} from '@playwright/test'

test('a reviewer uploads a verified fixture through the hydrated browser UI', async ({page}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await page.getByRole('button', {name: 'Upload result', exact: true}).click()
  const dialog = page.getByRole('dialog', {name: 'Upload Review Stack'})
  await expect(dialog).toBeVisible()
  await dialog.locator('input[type=file]').setInputFiles('fixtures/valid.reviewstack')
  const preview = dialog.getByRole('button', {name: 'Preview Review Stack', exact: true})
  await expect(preview).toBeVisible({timeout: 45_000})
  await preview.click()
  await expect(page).toHaveURL(/\/stack\//)
  await expect(page.getByText('Rephrased Commits', {exact: false}).first()).toBeVisible()
  const stackURL = new URL(page.url())
  const stackId = stackURL.pathname.split('/').at(-1)!
  await page.goto(`${stackURL.pathname.replace(/\/stack\/[^/]+$/, '/original')}?stack=${encodeURIComponent(stackId)}`)
  await expect(page.getByText('Source of Truth', {exact: true})).toBeVisible()
  expect(errors).toEqual([])
})
