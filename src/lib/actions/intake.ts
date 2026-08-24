'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function findVehicleByQrValue(qrValue: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vehicles')
    .select('id, registration_number, model')
    .eq('qr_code_value', qrValue)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function searchVehiclesByRegistration(query: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vehicles')
    .select('id, registration_number, model')
    .ilike('registration_number', `%${query}%`)
    .limit(10);
  if (error) throw error;
  return data;
}

export async function createIntake(formData: FormData) {
  const vehicleId = String(formData.get('vehicleId'));
  const odometerKm = Number(formData.get('odometerKm'));

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from('intakes')
    .insert({ vehicle_id: vehicleId, scanned_by: user!.id, odometer_km: odometerKm })
    .select('id')
    .single();
  if (error) throw error;

  redirect(`/shopfloor/inspect/${data.id}`);
}
