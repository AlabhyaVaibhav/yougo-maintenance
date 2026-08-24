'use client';

import { useRef, useState } from 'react';
import { QrScanner } from '@/components/QrScanner';
import { findVehicleByQrValue, searchVehiclesByRegistration, createIntake } from '@/lib/actions/intake';
import { SubmitButton } from '@/components/SubmitButton';

export default function ScanPage() {
  const [vehicle, setVehicle] = useState<{ id: string; registration_number: string; model: string } | null>(null);
  const [error, setError] = useState('');
  const [searching, setSearching] = useState(false);
  // Uncontrolled on purpose: a controlled input tied to React state can lose
  // text typed before hydration finishes — the DOM value updates immediately,
  // but the change event that would sync it into state is dropped because no
  // listener is attached yet, and the next re-render then overwrites the DOM
  // value back to the stale (empty) state. Reading the ref's live DOM value
  // at search time sidesteps that race entirely.
  const manualQueryRef = useRef<HTMLInputElement>(null);

  async function handleScan(qrValue: string) {
    const found = await findVehicleByQrValue(qrValue);
    if (!found) {
      setError(`No vehicle found for code "${qrValue}". Use manual search below.`);
      return;
    }
    setVehicle(found);
  }

  async function handleManualSearch() {
    setSearching(true);
    try {
      const manualQuery = manualQueryRef.current?.value ?? '';
      const found = await findVehicleByQrValue(manualQuery);
      if (found) {
        setVehicle(found);
        return;
      }

      const matches = await searchVehiclesByRegistration(manualQuery);
      if (matches.length === 0) {
        setError(`No vehicle found matching "${manualQuery}".`);
        return;
      }
      setVehicle(matches[0]);
    } finally {
      setSearching(false);
    }
  }

  if (vehicle) {
    return (
      <form action={createIntake} className="flex max-w-sm flex-col gap-3">
        <input type="hidden" name="vehicleId" value={vehicle.id} />
        <p>
          {vehicle.registration_number} — {vehicle.model}
        </p>
        <label>
          Odometer (km)
          <input name="odometerKm" type="number" min={0} required className="w-full border p-2" />
        </label>
        <SubmitButton pendingLabel="Starting…" className="bg-black p-2 text-white">
          Start Intake
        </SubmitButton>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <QrScanner onScan={handleScan} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex max-w-sm gap-2">
        <input
          ref={manualQueryRef}
          defaultValue=""
          placeholder="Or enter vehicle QR/registration code"
          className="flex-1 border p-2"
        />
        <button onClick={handleManualSearch} disabled={searching} className="bg-black px-3 text-white disabled:opacity-60">
          {searching ? 'Finding…' : 'Find'}
        </button>
      </div>
    </div>
  );
}
