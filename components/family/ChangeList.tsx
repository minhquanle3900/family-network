import React from 'react';
import { EntityChange } from '../../utils/changeDetails';

const ACTIONS: Record<EntityChange['action'], { label: string; style: string }> = {
  add: { label: 'Thêm', style: 'bg-emerald-100 text-emerald-800' },
  edit: { label: 'Sửa', style: 'bg-blue-100 text-blue-800' },
  remove: { label: 'Xoá', style: 'bg-red-100 text-red-800' },
};

/** People and places a change adds, edits (field by field: old → new) or removes. */
const ChangeList: React.FC<{ items: EntityChange[]; conflicts?: string[] }> = ({ items, conflicts = [] }) => {
  if (items.length === 0) return <p className="text-sm text-gray-500">Không có thay đổi nào.</p>;
  return (
    <ul className="divide-y rounded-lg border bg-white">
      {items.map((item) => (
        <li key={item.key} className="p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-1.5 py-0.5 rounded text-xs font-bold ${ACTIONS[item.action].style}`}>{ACTIONS[item.action].label}</span>
            <b className="text-gray-900">{item.kind === 'place' ? `Địa điểm ${item.name}` : item.name}</b>
            {conflicts.includes(item.key) && <span className="text-xs font-semibold text-amber-700">⚠ đã có người sửa sau khi đề xuất</span>}
          </div>
          {item.fields.length > 0 && (
            <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
              {item.fields.map((f) => (
                <React.Fragment key={f.label}>
                  <dt className="text-gray-500 whitespace-nowrap">{f.label}</dt>
                  <dd className="min-w-0 break-words">
                    {item.action === 'edit' && <><span className="text-gray-400 line-through">{f.from}</span> <span aria-hidden="true">→</span> </>}
                    <span className="font-semibold text-gray-800">{f.to}</span>
                  </dd>
                </React.Fragment>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ul>
  );
};

export default ChangeList;
