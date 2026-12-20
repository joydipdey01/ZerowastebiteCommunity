'use client';

import type { WorkflowStage } from '@/lib/types';

const STEPS: Array<{ key: WorkflowStage; label: string }> = [
  { key: 'listed', label: 'Listed' },
  { key: 'matched', label: 'Matched' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'collected', label: 'Collected' },
  { key: 'distributed', label: 'Distributed' }
];

const ORDER: Record<WorkflowStage, number> = {
  listed: 0,
  matched: 1,
  accepted: 2,
  collected: 3,
  distributed: 4,
  cancelled: -1
};

export function WorkflowStepper({
  stage,
  pickupCode
}: {
  stage: WorkflowStage;
  pickupCode?: string | null;
}) {
  if (stage === 'cancelled') {
    return (
      <div className="wf-steps" aria-label="Workflow status">
        <span className="wf-step cancelled">Cancelled</span>
      </div>
    );
  }

  const currentIdx = ORDER[stage] ?? 0;

  return (
    <div>
      <div className="wf-steps" aria-label="Smart workflow progress">
        {STEPS.map((s, i) => {
          const cls =
            i < currentIdx || (stage === 'distributed' && i === 4)
              ? 'done'
              : i === currentIdx
                ? 'current'
                : '';
          return (
            <span key={s.key} className={`wf-step ${cls}`}>
              {i < currentIdx || (stage === 'distributed' && i === 4) ? '✓ ' : ''}
              {s.label}
            </span>
          );
        })}
      </div>
      {pickupCode && stage !== 'distributed' && (
        <div style={{ marginTop: '.35rem' }}>
          <span className="pickup-code" title="Share this code at collection">
            Code: {pickupCode}
          </span>
        </div>
      )}
    </div>
  );
}
