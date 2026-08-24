'use client';

import { useState } from 'react';
import { QrScanner } from '@/components/QrScanner';
import { findVehicleByQrValue, createIntake } from '@/lib/actions/intake';

export default function ScanPage() {
  const [vehicle, setVehicle] = useState<{ id: string; registration_number: string; model: string } | null>(null);
  const [manualQuery, setManualQuery] = useState('');
  const [error, setError] = useState('');

  async function handleScan(qrValue: string) {
    const found = await findVehicleByQrValue(qrValue);
    if (!found) {
      setError(`No vehicle found for code "${qrValue}". Use manual search below.`);
      return;
    }
    setVehicle(found);
  }

  async function handleManualSearch() {
    const found = await findVehicleByQrValue(manualQuery);
    if (!found) {
      setError(`No vehicle found matching "${manualQuery}".`);
      return;
    }
    setVehicle(found);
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
        <button type="submit" className="bg-black p-2 text-white">
          Start Intake
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <QrScanner onScan={handleScan} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex max-w-sm gap-2">
        <input
          value={manualQuery}
          onChange={(e) => setManualQuery(e.target.value)}
          placeholder="Or enter vehicle QR/registration code"
          className="flex-1 border p-2"
        />
        <button onClick={handleManualSearch} className="bg-black px-3 text-white">
          Find
        </button>
      </div>
    </div>
  );
}
