import { ComponentFixture, TestBed } from '@angular/core/testing';
import { parseTrainingData, TrainingData } from './training-data';
import { trainingDataJson } from './training-data-test-fixtures';
import { AffectedDrillsSummary } from './affected-drills-summary';

describe('AffectedDrillsSummary', () => {
  let fixture: ComponentFixture<AffectedDrillsSummary>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AffectedDrillsSummary],
    }).compileComponents();
  });

  function render(drills: TrainingData['drills'], unusedMessage: string | null = null) {
    fixture = TestBed.createComponent(AffectedDrillsSummary);
    fixture.componentRef.setInput('drills', drills);
    fixture.componentRef.setInput('usedMessage', 'Used message');
    fixture.componentRef.setInput('manyMessage', 'Many message');
    fixture.componentRef.setInput('unusedMessage', unusedMessage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows all affected drills and the used message for up to four drills', () => {
    const firstDrill = parseTrainingData(JSON.parse(trainingDataJson)).drills[0];
    if (!firstDrill) {
      throw new Error('The test training data must contain a drill.');
    }
    const drills = Array.from({ length: 4 }, (_, index) => ({
      ...firstDrill,
      id: `drill-${index}`,
      title: `Drill ${index}`,
    }));
    const element = render(drills);

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Used message');
    expect(element.querySelectorAll('li')).toHaveLength(4);
  });

  it('shows the many-used message and only two examples when more than four drills are affected', () => {
    const firstDrill = parseTrainingData(JSON.parse(trainingDataJson)).drills[0];
    if (!firstDrill) {
      throw new Error('The test training data must contain a drill.');
    }
    const drills = Array.from({ length: 5 }, (_, index) => ({
      ...firstDrill,
      id: `drill-${index}`,
      title: `Drill ${index}`,
    }));
    const element = render(drills);

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Many message');
    expect(element.querySelectorAll('li')).toHaveLength(2);
  });

  it('shows the optional unused message only when provided', () => {
    const drills: TrainingData['drills'] = [];
    const withUnusedMessage = render(drills, 'Unused message');
    expect(withUnusedMessage.textContent).toContain('Unused message');

    const withoutUnusedMessage = render(drills);
    expect(withoutUnusedMessage.textContent).not.toContain('Unused message');
    expect(withoutUnusedMessage.querySelector('[role="alert"]')).toBeNull();
  });
});
