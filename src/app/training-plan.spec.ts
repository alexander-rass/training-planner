import { Drill, ModificationDefinition, parseTrainingData } from './training-data';
import {
  formatWhatsAppPlan,
  ModificationSelectionMapping,
  markdownToWhatsApp,
  reconcileModificationSelections,
  reconcileTrainingPlan,
  StagePlan,
  whatsAppToMarkdown,
} from './training-plan';

const data = parseTrainingData({
  schemaVersion: 1,
  name: 'Practice session',
  catalog: {
    stages: [
      { id: 'game', label: 'Game', order: 3, defaultDrillCount: 1 },
      { id: 'main', label: 'Main part', order: 2, defaultDrillCount: 1 },
      { id: 'warmup', label: 'Warm-up', order: 1, defaultDrillCount: 1 },
    ],
    labels: [{ id: 'passing', label: 'Passing' }],
    mainFilterLabelIds: ['passing'],
    modifications: [
      {
        id: 'player-selection',
        label: 'Player selection',
        type: 'single-select',
        options: [{ id: 'index', label: 'Called by number/index' }],
      },
    ],
  },
  drills: [
    {
      id: 'diamond',
      title: 'Passing Diamond',
      availableStageIds: ['warmup', 'main'],
      labelIds: ['passing'],
      descriptionMarkdown: 'Players form a diamond (**10m x 10m**).\n- Pass to _the back foot_.',
      coachingPoints: ['Keep **moving**.'],
      modificationIds: ['player-selection'],
    },
  ],
});

describe('formatWhatsAppPlan', () => {
  it('orders populated stages and includes drill descriptions and selected options', () => {
    const plans: StagePlan[] = [
      {
        stageId: 'main',
        slots: [{ drillId: 'diamond', modificationSelections: {} }],
      },
      {
        stageId: 'warmup',
        slots: [
          {
            drillId: 'diamond',
            modificationSelections: { 'player-selection': 'index' },
          },
        ],
      },
      { stageId: 'game', slots: [{ drillId: null, modificationSelections: {} }] },
    ];

    expect(formatWhatsAppPlan(data, plans, 'Coaching points')).toBe(
      [
        '*Warm-up*',
        '- *Passing Diamond*',
        '  Players form a diamond (*10m x 10m*).',
        '  - Pass to _the back foot_.',
        '  *Coaching points:*',
        '  - Keep *moving*.',
        '  - *Player selection:* Called by number/index',
        '',
        '*Main part*',
        '- *Passing Diamond*',
        '  Players form a diamond (*10m x 10m*).',
        '  - Pass to _the back foot_.',
        '  *Coaching points:*',
        '  - Keep *moving*.',
        '',
        '*Game*',
      ].join('\n'),
    );
  });

  it('includes every stage when no drills are selected', () => {
    const plans: StagePlan[] = [
      { stageId: 'warmup', slots: [{ drillId: null, modificationSelections: {} }] },
      { stageId: 'main', slots: [{ drillId: null, modificationSelections: {} }] },
    ];

    expect(formatWhatsAppPlan(data, plans, 'Coaching points')).toBe(
      '*Warm-up*\n\n*Main part*\n\n*Game*',
    );
  });
});

describe('reconcileModificationSelections', () => {
  const sourceModification: ModificationDefinition = {
    id: 'source',
    label: 'Source',
    type: 'single-select',
    options: [
      { id: 'source-option', label: 'Source option' },
      { id: 'source-other', label: 'Other source option' },
    ],
  };
  const targetModification: ModificationDefinition = {
    id: 'target',
    label: 'Target',
    type: 'single-select',
    options: [
      { id: 'target-option', label: 'Target option' },
      { id: 'target-existing', label: 'Existing target option' },
    ],
  };
  const availableDrill: Drill = {
    id: 'test-drill',
    title: 'Test drill',
    availableStageIds: ['warmup'],
    labelIds: [],
    descriptionMarkdown: '',
    modificationIds: ['source', 'target'],
  };

  it('keeps only selections that still reference available modifications and options', () => {
    expect(
      reconcileModificationSelections(
        {
          source: 'source-option',
          target: 'missing-option',
          removed: 'removed-option',
        },
        availableDrill,
        [sourceModification, targetModification],
      ),
    ).toEqual({ source: 'source-option' });
  });

  it('maps a deleted modification and its selected option to the replacement', () => {
    const drill = { ...availableDrill, modificationIds: ['target'] };
    const mapping: ModificationSelectionMapping = {
      source: {
        targetModificationId: 'target',
        optionIds: { 'source-option': 'target-option' },
      },
    };

    expect(
      reconcileModificationSelections(
        { source: 'source-option' },
        drill,
        [targetModification],
        mapping,
      ),
    ).toEqual({ target: 'target-option' });
  });

  it('keeps an existing target choice when a reassigned choice would collide with it', () => {
    const mapping: ModificationSelectionMapping = {
      source: {
        targetModificationId: 'target',
        optionIds: { 'source-option': 'target-option' },
      },
    };

    expect(
      reconcileModificationSelections(
        { source: 'source-option', target: 'target-existing' },
        availableDrill,
        [sourceModification, targetModification],
        mapping,
      ),
    ).toEqual({ target: 'target-existing' });
  });

  it('maps deleted options within the same modification and drops unmapped selections', () => {
    const mapping: ModificationSelectionMapping = {
      source: {
        targetModificationId: 'source',
        optionIds: { 'source-option': 'source-other' },
      },
    };

    expect(
      reconcileModificationSelections(
        { source: 'source-option', target: 'target-option' },
        availableDrill,
        [sourceModification, targetModification],
        mapping,
      ),
    ).toEqual({ source: 'source-other', target: 'target-option' });

    expect(
      reconcileModificationSelections(
        { source: 'source-option' },
        availableDrill,
        [sourceModification, targetModification],
        {
          source: { targetModificationId: 'target', optionIds: {} },
        },
      ),
    ).toEqual({});
  });
});

describe('reconcileTrainingPlan', () => {
  it('adds and removes stages, resizes changed defaults, and removes invalid drills', () => {
    const previousPlans: StagePlan[] = [
      {
        stageId: 'warmup',
        slots: [
          { drillId: 'diamond', modificationSelections: { 'player-selection': 'index' } },
          { drillId: 'removed', modificationSelections: {} },
        ],
      },
      {
        stageId: 'game',
        slots: [{ drillId: 'diamond', modificationSelections: {} }],
      },
    ];
    const previousDefaultDrillCounts = new Map([
      ['warmup', 2],
      ['game', 1],
    ]);

    const dataWithoutGame = {
      ...data,
      catalog: {
        ...data.catalog,
        stages: data.catalog.stages.filter((stage) => stage.id !== 'game'),
      },
    };
    const reconciled = reconcileTrainingPlan(
      dataWithoutGame,
      previousPlans,
      previousDefaultDrillCounts,
      new Set(['passing', 'removed-label']),
    );

    expect(reconciled.stagePlans.map((plan) => plan.stageId)).toEqual(['warmup', 'main']);
    expect(reconciled.stagePlans[0]?.slots).toHaveLength(1);
    expect(reconciled.stagePlans[0]?.slots[0]?.modificationSelections).toEqual({
      'player-selection': 'index',
    });
    expect(reconciled.stagePlans[1]?.slots).toHaveLength(1);
    expect(reconciled.stagePlans[1]?.slots[0]?.drillId).toBeNull();
    expect(reconciled.selectedLabelIds).toEqual(new Set(['passing']));
  });

  it('clears a drill when it is no longer available for the stage', () => {
    const previousPlans: StagePlan[] = [
      {
        stageId: 'main',
        slots: [
          {
            drillId: 'diamond',
            modificationSelections: { 'player-selection': 'index' },
          },
        ],
      },
    ];
    const dataWithoutMainAssignment = {
      ...data,
      drills: data.drills.map((drill) =>
        drill.id === 'diamond' ? { ...drill, availableStageIds: ['warmup'] } : drill,
      ),
    };

    const reconciled = reconcileTrainingPlan(
      dataWithoutMainAssignment,
      previousPlans,
      new Map([['main', 1]]),
      new Set(),
    );

    expect(reconciled.stagePlans.find((plan) => plan.stageId === 'main')?.slots).toEqual([
      { drillId: null, modificationSelections: {} },
    ]);
  });

  it('applies modification mappings while preserving valid selections', () => {
    const previousPlans: StagePlan[] = [
      {
        stageId: 'warmup',
        slots: [
          {
            drillId: 'diamond',
            modificationSelections: { 'player-selection': 'index' },
          },
        ],
      },
    ];
    const targetModification: ModificationDefinition = {
      id: 'target-layout',
      label: 'Target layout',
      type: 'single-select',
      options: [{ id: 'circle', label: 'Circle' }],
    };
    const changedData = {
      ...data,
      catalog: {
        ...data.catalog,
        modifications: [targetModification],
      },
      drills: data.drills.map((drill) =>
        drill.id === 'diamond' ? { ...drill, modificationIds: ['target-layout'] } : drill,
      ),
    };

    const reconciled = reconcileTrainingPlan(
      changedData,
      previousPlans,
      new Map([['warmup', 1]]),
      new Set(),
      {
        'player-selection': {
          targetModificationId: 'target-layout',
          optionIds: { index: 'circle' },
        },
      },
    );

    expect(reconciled.stagePlans[0]?.slots[0]?.modificationSelections).toEqual({
      'target-layout': 'circle',
    });
  });
});

describe('markdownToWhatsApp', () => {
  it('converts common Markdown emphasis, headings, lists, and links', () => {
    expect(
      markdownToWhatsApp(
        '# Coaching points\nOpen **your body**, *check shoulders*, and ~~stop~~.\n1. Receive\n[Passing](https://example.test)',
      ),
    ).toBe(
      '*Coaching points*\nOpen *your body*, _check shoulders_, and ~stop~.\n1. Receive\nPassing (https://example.test)',
    );
  });

  it('omits remote image URLs from the copied WhatsApp text', () => {
    expect(markdownToWhatsApp('![training diagram](https://tracker.example/pixel.png)')).toBe(
      'training diagram',
    );
  });
});

describe('whatsAppToMarkdown', () => {
  it('converts WhatsApp formatting markers for a formatted in-app preview', () => {
    expect(
      whatsAppToMarkdown(
        '*Warm-up*\n- *Passing Diamond*\n  Players **open body**.\n  - *Player selection:* Stand in line',
      ),
    ).toBe(
      '## Warm-up\n- **Passing Diamond**\n  Players **open body**.\n  - **Player selection:** Stand in line',
    );
  });
});
