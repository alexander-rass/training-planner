import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const sampleDatasetPath = resolve(__dirname, '../data/sampledata.json');

async function loadSampleDataset(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('en');
  await page.locator('input[type="file"]').setInputFiles(sampleDatasetPath);
  await expect(page.getByRole('heading', { name: 'Filter drills by label' })).toBeVisible();
}

async function selectSampleDrill(page: Page): Promise<void> {
  const warmup = page.locator('.stage').filter({
    has: page.getByRole('heading', { name: 'Warm-up' }),
  });
  await warmup.getByLabel('Choose a drill').selectOption('drill-001');
}

test('loads data and previews a selected drill and modification', async ({ page }) => {
  await loadSampleDataset(page);
  await selectSampleDrill(page);
  await page.getByLabel('Player selection').selectOption('line');

  const preview = page.getByRole('region', { name: 'Formatted WhatsApp message preview' });
  await expect(preview).toContainText('4-Cone Passing Diamond');
  await expect(preview).toContainText('Stand in line');
});

test('cancels modification deletion, then reassigns it and preserves the selected option', async ({
  page,
}) => {
  await loadSampleDataset(page);
  await selectSampleDrill(page);
  await page.getByLabel('Player selection').selectOption('line');
  await page.getByRole('button', { name: 'Edit data' }).click();
  await page.locator('.modifications-section-card').click();
  await page.getByRole('button', { name: 'Player selection', exact: true }).click();

  const detail = page.locator('.modification-editor-row').filter({
    has: page.getByLabel('Modification name'),
  });
  await detail.getByRole('button', { name: 'Delete modification' }).click();
  let deletionPanel = page.locator('.modification-delete-panel');
  await deletionPanel.getByRole('button', { name: 'Cancel' }).click();
  await expect(deletionPanel).toHaveCount(0);
  await expect(detail.getByLabel('Modification name')).toHaveValue('Player selection');

  await detail.getByRole('button', { name: 'Delete modification' }).click();
  deletionPanel = page.locator('.modification-delete-panel');
  await deletionPanel.getByLabel('Reassign affected drills to').selectOption({
    label: 'Intensity / pace',
  });
  await deletionPanel.getByLabel('Stand in line').selectOption({ label: 'Medium' });
  await deletionPanel.getByRole('button', { name: 'Delete modification' }).click();
  await page.getByRole('button', { name: 'Return to planner' }).click();

  await expect(page.getByLabel('Intensity / pace')).toHaveValue('medium');
  await expect(
    page.getByRole('region', { name: 'Formatted WhatsApp message preview' }),
  ).toContainText('Medium');
});

test('edits and exports JSON while preserving optional diagram data', async ({ page }) => {
  await loadSampleDataset(page);
  await page.getByRole('button', { name: 'Edit data' }).click();
  await page.getByLabel('Training dataset name').fill('Smoke Test Dataset');
  await page.getByLabel('Training dataset name').press('Tab');
  await page.locator('.drills-section-card').click();
  await page.getByRole('button', { name: '4-Cone Passing Diamond' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Edited Passing Diamond');
  await page.getByLabel('Title', { exact: true }).press('Tab');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export edited JSON' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('Smoke-Test-Dataset-export.json');

  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const exported = JSON.parse(await readFile(downloadPath!, 'utf8')) as {
    name: string;
    drills: Array<{ title: string; diagram?: unknown }>;
  };
  expect(exported.name).toBe('Smoke Test Dataset');
  expect(exported.drills[0]?.title).toBe('Edited Passing Diamond');
  expect(exported.drills[0]?.diagram).toEqual({
    fieldType: 'half-pitch',
    elements: [
      { type: 'cone', x: 20, y: 50, color: 'yellow' },
      { type: 'player', x: 18, y: 50, team: 'A', label: '1' },
      { type: 'goal-mini', x: 80, y: 30, rotation: 90 },
    ],
  });
});

test('uploads, previews, exports, and deletes drill images', async ({ page }) => {
  await loadSampleDataset(page);
  await page.getByRole('button', { name: 'Edit data' }).click();
  await page.locator('.drills-section-card').click();
  await page.getByRole('button', { name: '4-Cone Passing Diamond' }).click();

  const imageBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0y8AAAAASUVORK5CYII=';
  await expect(page.getByRole('button', { name: 'Choose images' })).toBeVisible();
  await page.locator('.editor-images input[type="file"]').setInputFiles({
    name: 'training-photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(imageBase64, 'base64'),
  });
  await expect(page.locator('.editor-image-item img')).toHaveAttribute(
    'src',
    `data:image/png;base64,${imageBase64}`,
  );

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export edited JSON' }).click();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const exported = JSON.parse(await readFile(downloadPath!, 'utf8')) as {
    drills: Array<{ id: string; images: Array<{ mimeType: string; base64: string }> }>;
  };
  expect(exported.drills.find((drill) => drill.id === 'drill-001')?.images).toEqual([
    expect.objectContaining({ mimeType: 'image/png', base64: imageBase64 }),
  ]);

  await page.getByRole('button', { name: 'Return to planner' }).click();
  await selectSampleDrill(page);
  await expect(page.locator('.drill-image-gallery img')).toHaveAttribute(
    'src',
    `data:image/png;base64,${imageBase64}`,
  );

  await page.getByRole('button', { name: 'Edit data' }).click();
  await page.locator('.drills-section-card').click();
  await page.getByRole('button', { name: '4-Cone Passing Diamond' }).click();
  await page.getByRole('button', { name: 'Delete image 1' }).click();
  await expect(page.locator('.editor-image-item')).toHaveCount(0);

  await page.getByRole('button', { name: 'Return to planner' }).click();
  await expect(page.locator('.drill-image-gallery')).toHaveCount(0);
});

test('keeps the editor controls within common viewport widths', async ({ page }) => {
  await loadSampleDataset(page);
  await page.getByRole('button', { name: 'Edit data' }).click();
  await page.locator('.modifications-section-card').click();
  await expect(page.getByRole('heading', { name: 'Manage modifications' })).toBeVisible();

  for (const width of [390, 760, 1279, 1281]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction(
      (expectedWidth) =>
        window.innerWidth === expectedWidth &&
        document.documentElement.clientWidth === expectedWidth,
      width,
    );

    const layout = await page.evaluate(() => {
      const viewportWidth = window.innerWidth;
      const controls = [...document.querySelectorAll('button, input, select, textarea')]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            label:
              element.getAttribute('aria-label') || element.textContent?.trim() || element.tagName,
            visible:
              rect.width > 0 &&
              rect.height > 0 &&
              element.checkVisibility({ visibilityProperty: true }),
            left: rect.left,
            right: rect.right,
          };
        })
        .filter((control) => control.visible);
      return {
        viewportWidth,
        documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        outOfBounds: controls.filter(
          (control) => control.left < -1 || control.right > viewportWidth + 1,
        ),
      };
    });

    expect(layout.documentWidth, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(
      layout.viewportWidth,
    );
    expect(layout.outOfBounds, `clipped controls at ${width}px`).toEqual([]);
  }
});
