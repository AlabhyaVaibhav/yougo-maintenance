import { CHECKLIST_ITEMS } from '@/lib/domain/checklist';

export function ChecklistForm() {
  return (
    <div className="flex flex-col gap-4">
      {CHECKLIST_ITEMS.map((item) => (
        <fieldset key={item} className="border p-2">
          <legend>{item}</legend>
          <label className="mr-4">
            <input type="radio" name={`checklist_${item}`} value="ok" defaultChecked /> OK
          </label>
          <label>
            <input type="radio" name={`checklist_${item}`} value="issue" /> Issue
          </label>
          <input
            name={`checklist_notes_${item}`}
            placeholder="Notes (optional)"
            className="mt-1 w-full border p-1"
          />
        </fieldset>
      ))}
    </div>
  );
}
