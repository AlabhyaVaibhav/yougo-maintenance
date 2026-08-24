import { ChecklistForm } from '@/components/ChecklistForm';
import { createInspection } from '@/lib/actions/inspection';
import { SubmitButton } from '@/components/SubmitButton';

export default async function InspectPage({ params }: { params: Promise<{ intakeId: string }> }) {
  const { intakeId } = await params;

  return (
    <form action={createInspection} encType="multipart/form-data" className="flex max-w-md flex-col gap-4">
      <input type="hidden" name="intakeId" value={intakeId} />
      <ChecklistForm />
      <label>
        Notes
        <textarea name="notes" className="w-full border p-2" />
      </label>
      <label>
        Photos
        <input type="file" name="photos" accept="image/*" multiple className="w-full" />
      </label>
      <SubmitButton pendingLabel="Submitting…" className="bg-black p-2 text-white">
        Submit Inspection
      </SubmitButton>
    </form>
  );
}
