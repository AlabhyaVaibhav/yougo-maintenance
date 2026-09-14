export type UserRole = 'intake_inspector' | 'workshop_manager' | 'technician';
export type TaskStatus = 'pending' | 'in_progress' | 'done';
export type JobCardStatus = 'open' | 'in_progress' | 'completed' | 'closed';
export type ChecklistItemStatus = 'ok' | 'issue';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; name: string; role: UserRole; created_at: string };
        Insert: { id: string; name: string; role: UserRole };
        Update: Partial<{ name: string; role: UserRole }>;
        Relationships: [];
      };
      vehicles: {
        Row: { id: string; registration_number: string; model: string; qr_code_value: string; created_at: string };
        Insert: { registration_number: string; model: string; qr_code_value: string };
        Update: Partial<{ registration_number: string; model: string; qr_code_value: string }>;
        Relationships: [];
      };
      intakes: {
        Row: { id: string; vehicle_id: string; scanned_by: string; odometer_km: number; arrived_at: string };
        Insert: { vehicle_id: string; scanned_by: string; odometer_km: number };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'intakes_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'intakes_scanned_by_fkey';
            columns: ['scanned_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      inspections: {
        Row: { id: string; intake_id: string; inspector_id: string; notes: string; created_at: string };
        Insert: { intake_id: string; inspector_id: string; notes: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'inspections_intake_id_fkey';
            columns: ['intake_id'];
            isOneToOne: false;
            referencedRelation: 'intakes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'inspections_inspector_id_fkey';
            columns: ['inspector_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      inspection_checklist_items: {
        Row: { id: string; inspection_id: string; item_name: string; status: ChecklistItemStatus; notes: string };
        Insert: { inspection_id: string; item_name: string; status: ChecklistItemStatus; notes: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'inspection_checklist_items_inspection_id_fkey';
            columns: ['inspection_id'];
            isOneToOne: false;
            referencedRelation: 'inspections';
            referencedColumns: ['id'];
          },
        ];
      };
      inspection_photos: {
        Row: { id: string; inspection_id: string; url: string };
        Insert: { inspection_id: string; url: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'inspection_photos_inspection_id_fkey';
            columns: ['inspection_id'];
            isOneToOne: false;
            referencedRelation: 'inspections';
            referencedColumns: ['id'];
          },
        ];
      };
      job_cards: {
        Row: { id: string; intake_id: string; created_by: string; status: JobCardStatus; created_at: string };
        Insert: { intake_id: string; created_by: string; status?: JobCardStatus };
        Update: Partial<{ status: JobCardStatus }>;
        Relationships: [
          {
            foreignKeyName: 'job_cards_intake_id_fkey';
            columns: ['intake_id'];
            isOneToOne: false;
            referencedRelation: 'intakes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_cards_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      job_card_tasks: {
        Row: {
          id: string; job_card_id: string; description: string; assigned_to: string;
          status: TaskStatus; parts_cost: number; labor_cost: number; updated_at: string;
        };
        Insert: { job_card_id: string; description: string; assigned_to: string };
        Update: Partial<{ parts_cost: number; labor_cost: number; status: TaskStatus }>;
        Relationships: [
          {
            foreignKeyName: 'job_card_tasks_job_card_id_fkey';
            columns: ['job_card_id'];
            isOneToOne: false;
            referencedRelation: 'job_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_card_tasks_assigned_to_fkey';
            columns: ['assigned_to'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      update_own_task_status: {
        Args: { p_task_id: string; p_status: TaskStatus };
        Returns: void;
      };
    };
  };
}
