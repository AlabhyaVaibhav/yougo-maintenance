import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase/database.types';

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const USERS = [
  { email: 'manager@yougo.test', name: 'Workshop Manager', role: 'workshop_manager' as const },
  { email: 'inspector@yougo.test', name: 'Intake Inspector', role: 'intake_inspector' as const },
  { email: 'tech@yougo.test', name: 'Technician', role: 'technician' as const },
];

async function main() {
  for (const u of USERS) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: 'password123',
      email_confirm: true,
    });
    if (error) throw error;

    const { error: profileError } = await supabase
      .from('profiles')
      .insert({ id: data.user.id, name: u.name, role: u.role });
    if (profileError) throw profileError;

    console.log(`created ${u.role}: ${u.email}`);
  }

  const { error: vehicleError } = await supabase.from('vehicles').insert([
    { registration_number: 'WB-01-AB-1234', model: 'Maruti Eeco', qr_code_value: 'YOUGO-VH-001' },
    { registration_number: 'WB-01-CD-5678', model: 'Tata Ace', qr_code_value: 'YOUGO-VH-002' },
  ]);
  if (vehicleError) throw vehicleError;

  console.log('seeded 2 vehicles');
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
