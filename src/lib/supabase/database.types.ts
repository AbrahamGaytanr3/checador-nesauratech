export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      absences: {
        Row: {
          company_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          document_path: string | null
          employee_id: string
          end_date: string
          id: string
          reason: string | null
          requested_by: string | null
          self_requested: boolean
          start_date: string
          status: Database["public"]["Enums"]["absence_status"]
          type: Database["public"]["Enums"]["absence_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          document_path?: string | null
          employee_id: string
          end_date: string
          id?: string
          reason?: string | null
          requested_by?: string | null
          self_requested?: boolean
          start_date: string
          status?: Database["public"]["Enums"]["absence_status"]
          type: Database["public"]["Enums"]["absence_type"]
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          document_path?: string | null
          employee_id?: string
          end_date?: string
          id?: string
          reason?: string | null
          requested_by?: string | null
          self_requested?: boolean
          start_date?: string
          status?: Database["public"]["Enums"]["absence_status"]
          type?: Database["public"]["Enums"]["absence_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "absences_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absences_employee_id_company_id_fkey"
            columns: ["employee_id", "company_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      attendance_attempts: {
        Row: {
          accuracy_m: number | null
          branch_id: string | null
          company_id: string | null
          created_at: string
          distance_m: number | null
          employee_id: string | null
          event_type:
            | Database["public"]["Enums"]["attendance_event_type"]
            | null
          id: string
          method: Database["public"]["Enums"]["registration_method"] | null
          reason_code: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy_m?: number | null
          branch_id?: string | null
          company_id?: string | null
          created_at?: string
          distance_m?: number | null
          employee_id?: string | null
          event_type?:
            | Database["public"]["Enums"]["attendance_event_type"]
            | null
          id?: string
          method?: Database["public"]["Enums"]["registration_method"] | null
          reason_code: string
          user_id?: string | null
        }
        Update: {
          accuracy_m?: number | null
          branch_id?: string | null
          company_id?: string | null
          created_at?: string
          distance_m?: number | null
          employee_id?: string | null
          event_type?:
            | Database["public"]["Enums"]["attendance_event_type"]
            | null
          id?: string
          method?: Database["public"]["Enums"]["registration_method"] | null
          reason_code?: string
          user_id?: string | null
        }
        Relationships: []
      }
      attendance_correction_requests: {
        Row: {
          company_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          employee_id: string
          event_id: string | null
          id: string
          kind: string
          proposed_event_type:
            | Database["public"]["Enums"]["attendance_event_type"]
            | null
          proposed_timestamp: string | null
          reason: string
          resulting_event_id: string | null
          status: Database["public"]["Enums"]["correction_request_status"]
          work_date: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          employee_id: string
          event_id?: string | null
          id?: string
          kind: string
          proposed_event_type?:
            | Database["public"]["Enums"]["attendance_event_type"]
            | null
          proposed_timestamp?: string | null
          reason: string
          resulting_event_id?: string | null
          status?: Database["public"]["Enums"]["correction_request_status"]
          work_date: string
        }
        Update: {
          company_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          employee_id?: string
          event_id?: string | null
          id?: string
          kind?: string
          proposed_event_type?:
            | Database["public"]["Enums"]["attendance_event_type"]
            | null
          proposed_timestamp?: string | null
          reason?: string
          resulting_event_id?: string | null
          status?: Database["public"]["Enums"]["correction_request_status"]
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_correction_requests_employee_id_company_id_fkey"
            columns: ["employee_id", "company_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "attendance_correction_requests_event_id_company_id_fkey"
            columns: ["event_id", "company_id"]
            isOneToOne: false
            referencedRelation: "attendance_events"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      attendance_events: {
        Row: {
          accuracy_m: number | null
          alt_reason: string | null
          branch_id: string
          commission_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          distance_m: number | null
          employee_id: string
          event_type: Database["public"]["Enums"]["attendance_event_type"]
          id: string
          idempotency_key: string | null
          latitude: number | null
          longitude: number | null
          method: Database["public"]["Enums"]["attendance_method"]
          origin: string
          qr_token_id: string | null
          reason: string | null
          received_at: string | null
          seq: number
          server_timestamp: string
          status: Database["public"]["Enums"]["attendance_event_status"]
          timezone: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy_m?: number | null
          alt_reason?: string | null
          branch_id: string
          commission_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          distance_m?: number | null
          employee_id: string
          event_type: Database["public"]["Enums"]["attendance_event_type"]
          id?: string
          idempotency_key?: string | null
          latitude?: number | null
          longitude?: number | null
          method: Database["public"]["Enums"]["attendance_method"]
          origin?: string
          qr_token_id?: string | null
          reason?: string | null
          received_at?: string | null
          seq?: never
          server_timestamp?: string
          status?: Database["public"]["Enums"]["attendance_event_status"]
          timezone: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          accuracy_m?: number | null
          alt_reason?: string | null
          branch_id?: string
          commission_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          distance_m?: number | null
          employee_id?: string
          event_type?: Database["public"]["Enums"]["attendance_event_type"]
          id?: string
          idempotency_key?: string | null
          latitude?: number | null
          longitude?: number | null
          method?: Database["public"]["Enums"]["attendance_method"]
          origin?: string
          qr_token_id?: string | null
          reason?: string | null
          received_at?: string | null
          seq?: never
          server_timestamp?: string
          status?: Database["public"]["Enums"]["attendance_event_status"]
          timezone?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_events_branch_id_company_id_fkey"
            columns: ["branch_id", "company_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "attendance_events_commission_fk"
            columns: ["commission_id", "company_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "attendance_events_employee_id_company_id_fkey"
            columns: ["employee_id", "company_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "attendance_events_qr_token_id_fkey"
            columns: ["qr_token_id"]
            isOneToOne: false
            referencedRelation: "qr_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          after_data: Json | null
          before_data: Json | null
          company_id: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          company_id?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: never
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          company_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: never
        }
        Relationships: []
      }
      branch_holidays: {
        Row: {
          branch_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          holiday_date: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          holiday_date: string
          id?: string
          name: string
        }
        Update: {
          branch_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          holiday_date?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_holidays_branch_id_company_id_fkey"
            columns: ["branch_id", "company_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "branch_holidays_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address: string | null
          company_id: string
          created_at: string
          id: string
          name: string
          registration_method:
            | Database["public"]["Enums"]["registration_method"]
            | null
          status: Database["public"]["Enums"]["record_status"]
          timezone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company_id: string
          created_at?: string
          id?: string
          name: string
          registration_method?:
            | Database["public"]["Enums"]["registration_method"]
            | null
          status?: Database["public"]["Enums"]["record_status"]
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          registration_method?:
            | Database["public"]["Enums"]["registration_method"]
            | null
          status?: Database["public"]["Enums"]["record_status"]
          timezone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      commissions: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          company_id: string
          created_at: string
          created_by: string | null
          dest_lat: number
          dest_lng: number
          destination_name: string
          edit_reason: string | null
          edited_at: string | null
          edited_by: string | null
          employee_id: string
          ends_on: string
          group_id: string | null
          id: string
          notes: string | null
          radius_m: number
          shift: Json | null
          starts_on: string
          status: Database["public"]["Enums"]["commission_status"]
          timezone: string
          app_commission_shift_from: string | null
          app_commission_shift_revert: undefined | null
        }
        ComputedFields:
          | "app_commission_shift_from"
          | "app_commission_shift_revert"
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          dest_lat: number
          dest_lng: number
          destination_name: string
          edit_reason?: string | null
          edited_at?: string | null
          edited_by?: string | null
          employee_id: string
          ends_on: string
          group_id?: string | null
          id?: string
          notes?: string | null
          radius_m: number
          shift?: Json | null
          starts_on: string
          status?: Database["public"]["Enums"]["commission_status"]
          timezone: string
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          dest_lat?: number
          dest_lng?: number
          destination_name?: string
          edit_reason?: string | null
          edited_at?: string | null
          edited_by?: string | null
          employee_id?: string
          ends_on?: string
          group_id?: string | null
          id?: string
          notes?: string | null
          radius_m?: number
          shift?: Json | null
          starts_on?: string
          status?: Database["public"]["Enums"]["commission_status"]
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "commissions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_employee_id_company_id_fkey"
            columns: ["employee_id", "company_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          employer_registration: string | null
          gps_max_accuracy_m: number
          gps_tolerance_m: number
          id: string
          legal_name: string | null
          name: string
          offline_max_hours: number
          overtime_threshold_minutes: number
          qr_ttl_seconds: number
          registration_method: Database["public"]["Enums"]["registration_method"]
          status: Database["public"]["Enums"]["record_status"]
          tax_id: string | null
          timezone_default: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employer_registration?: string | null
          gps_max_accuracy_m?: number
          gps_tolerance_m?: number
          id?: string
          legal_name?: string | null
          name: string
          offline_max_hours?: number
          overtime_threshold_minutes?: number
          qr_ttl_seconds?: number
          registration_method?: Database["public"]["Enums"]["registration_method"]
          status?: Database["public"]["Enums"]["record_status"]
          tax_id?: string | null
          timezone_default?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          employer_registration?: string | null
          gps_max_accuracy_m?: number
          gps_tolerance_m?: number
          id?: string
          legal_name?: string | null
          name?: string
          offline_max_hours?: number
          overtime_threshold_minutes?: number
          qr_ttl_seconds?: number
          registration_method?: Database["public"]["Enums"]["registration_method"]
          status?: Database["public"]["Enums"]["record_status"]
          tax_id?: string | null
          timezone_default?: string
          updated_at?: string
        }
        Relationships: []
      }
      employee_import_batches: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          created_count: number
          detail: NonNullable<Json>
          error_count: number
          id: string
          skipped_count: number
          source_name: string | null
          total_rows: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          created_count: number
          detail?: NonNullable<Json>
          error_count: number
          id?: string
          skipped_count: number
          source_name?: string | null
          total_rows: number
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          created_count?: number
          detail?: NonNullable<Json>
          error_count?: number
          id?: string
          skipped_count?: number
          source_name?: string | null
          total_rows?: number
        }
        Relationships: [
          {
            foreignKeyName: "employee_import_batches_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_schedules: {
        Row: {
          company_id: string
          created_at: string
          effective_from: string
          effective_to: string | null
          employee_id: string
          id: string
          schedule_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          effective_from?: string
          effective_to?: string | null
          employee_id: string
          id?: string
          schedule_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          effective_from?: string
          effective_to?: string | null
          employee_id?: string
          id?: string
          schedule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_schedules_employee_id_company_id_fkey"
            columns: ["employee_id", "company_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "employee_schedules_schedule_id_company_id_fkey"
            columns: ["schedule_id", "company_id"]
            isOneToOne: false
            referencedRelation: "schedules"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      employees: {
        Row: {
          branch_id: string
          company_id: string
          created_at: string
          curp: string | null
          deactivated_at: string | null
          email: string | null
          employee_code: string
          full_name: string
          id: string
          job_title: string | null
          remote_days: number[]
          status: Database["public"]["Enums"]["record_status"]
          updated_at: string
          user_id: string | null
          work_mode: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          company_id: string
          created_at?: string
          curp?: string | null
          deactivated_at?: string | null
          email?: string | null
          employee_code: string
          full_name: string
          id?: string
          job_title?: string | null
          remote_days?: number[]
          status?: Database["public"]["Enums"]["record_status"]
          updated_at?: string
          user_id?: string | null
          work_mode?: string
        }
        Update: {
          branch_id?: string
          company_id?: string
          created_at?: string
          curp?: string | null
          deactivated_at?: string | null
          email?: string | null
          employee_code?: string
          full_name?: string
          id?: string
          job_title?: string | null
          remote_days?: number[]
          status?: Database["public"]["Enums"]["record_status"]
          updated_at?: string
          user_id?: string | null
          work_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_branch_id_company_id_fkey"
            columns: ["branch_id", "company_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_user_id_company_id_fkey"
            columns: ["user_id", "company_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      geofences: {
        Row: {
          active: boolean
          branch_id: string
          center_lat: number
          center_lng: number
          company_id: string
          created_at: string
          id: string
          name: string
          radius_m: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          branch_id: string
          center_lat: number
          center_lng: number
          company_id: string
          created_at?: string
          id?: string
          name?: string
          radius_m: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          branch_id?: string
          center_lat?: number
          center_lng?: number
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          radius_m?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "geofences_branch_id_company_id_fkey"
            columns: ["branch_id", "company_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      incidents: {
        Row: {
          company_id: string
          created_at: string
          detail: string | null
          employee_id: string
          event_id: string | null
          id: string
          incident_date: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["incident_status"]
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          detail?: string | null
          employee_id: string
          event_id?: string | null
          id?: string
          incident_date?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["incident_status"]
          type: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          detail?: string | null
          employee_id?: string
          event_id?: string | null
          id?: string
          incident_date?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["incident_status"]
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "incidents_employee_id_company_id_fkey"
            columns: ["employee_id", "company_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "incidents_event_id_company_id_fkey"
            columns: ["event_id", "company_id"]
            isOneToOne: false
            referencedRelation: "attendance_events"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      profiles: {
        Row: {
          company_id: string | null
          created_at: string
          full_name: string | null
          id: string
          status: Database["public"]["Enums"]["record_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          status?: Database["public"]["Enums"]["record_status"]
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          status?: Database["public"]["Enums"]["record_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_displays: {
        Row: {
          branch_id: string
          company_id: string
          created_at: string
          created_by: string | null
          device_token_hash: string | null
          id: string
          last_seen_at: string | null
          name: string
          paired_at: string | null
          pairing_code_hash: string | null
          pairing_expires_at: string | null
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          company_id: string
          created_at?: string
          created_by?: string | null
          device_token_hash?: string | null
          id?: string
          last_seen_at?: string | null
          name: string
          paired_at?: string | null
          pairing_code_hash?: string | null
          pairing_expires_at?: string | null
          revoked_at?: string | null
        }
        Update: {
          branch_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          device_token_hash?: string | null
          id?: string
          last_seen_at?: string | null
          name?: string
          paired_at?: string | null
          pairing_code_hash?: string | null
          pairing_expires_at?: string | null
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qr_displays_branch_id_company_id_fkey"
            columns: ["branch_id", "company_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      qr_tokens: {
        Row: {
          branch_id: string
          company_id: string
          created_at: string
          display_id: string | null
          expires_at: string
          id: string
          issued_by: string | null
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          company_id: string
          created_at?: string
          display_id?: string | null
          expires_at: string
          id?: string
          issued_by?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          branch_id?: string
          company_id?: string
          created_at?: string
          display_id?: string | null
          expires_at?: string
          id?: string
          issued_by?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_tokens_branch_id_company_id_fkey"
            columns: ["branch_id", "company_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "qr_tokens_display_id_fkey"
            columns: ["display_id"]
            isOneToOne: false
            referencedRelation: "qr_displays"
            referencedColumns: ["id"]
          },
        ]
      }
      schedules: {
        Row: {
          active: boolean
          branch_id: string | null
          break_minutes: number
          company_id: string
          created_at: string
          crosses_midnight: boolean | null
          days_of_week: number[]
          end_time: string
          id: string
          is_special: boolean
          name: string
          shift_type: string
          start_time: string
          tolerance_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          branch_id?: string | null
          break_minutes?: number
          company_id: string
          created_at?: string
          crosses_midnight?: never
          days_of_week?: number[]
          end_time: string
          id?: string
          is_special?: boolean
          name: string
          shift_type?: string
          start_time: string
          tolerance_minutes?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          branch_id?: string | null
          break_minutes?: number
          company_id?: string
          created_at?: string
          crosses_midnight?: never
          days_of_week?: number[]
          end_time?: string
          id?: string
          is_special?: boolean
          name?: string
          shift_type?: string
          start_time?: string
          tolerance_minutes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedules_branch_id_company_id_fkey"
            columns: ["branch_id", "company_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "schedules_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          company_id: string
          created_at: string
          ends_at: string | null
          id: string
          max_employees: number
          plan_code: string
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          ends_at?: string | null
          id?: string
          max_employees?: number
          plan_code?: string
          starts_at?: string
          status?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          max_employees?: number
          plan_code?: string
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          branch_id: string | null
          company_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          company_id: string
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          branch_id?: string | null
          company_id?: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_branch_id_company_id_fkey"
            columns: ["branch_id", "company_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "user_roles_user_id_company_id_fkey"
            columns: ["user_id", "company_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      app_absence_doc_path_ok: {
        Args: { p_company: string; p_employee: string; p_path: string }
        Returns: boolean
      }
      app_active_commission: {
        Args: { p_at: string; p_employee: string }
        Returns: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          company_id: string
          created_at: string
          created_by: string | null
          dest_lat: number
          dest_lng: number
          destination_name: string
          edit_reason: string | null
          edited_at: string | null
          edited_by: string | null
          employee_id: string
          ends_on: string
          group_id: string | null
          id: string
          notes: string | null
          radius_m: number
          shift: Json | null
          starts_on: string
          status: Database["public"]["Enums"]["commission_status"]
          timezone: string
        }
        SetofOptions: {
          from: "*"
          to: "commissions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      app_can_access_absence_doc: { Args: { p_name: string }; Returns: boolean }
      app_can_supervise_branch: {
        Args: { p_branch: string; p_company: string }
        Returns: boolean
      }
      app_can_supervise_employee: {
        Args: { p_company: string; p_employee: string }
        Returns: boolean
      }
      app_commission_shift_apply: {
        Args: {
          p_c: Omit<
            Database["public"]["Tables"]["commissions"]["Row"],
            Database["public"]["Tables"]["commissions"]["ComputedFields"]
          >
          p_from: string
          p_schedule_id: string
        }
        Returns: Json
      }
      app_commission_shift_from: {
        Args: {
          p_c: Omit<
            Database["public"]["Tables"]["commissions"]["Row"],
            Database["public"]["Tables"]["commissions"]["ComputedFields"]
          >
        }
        Returns: string
      }
      app_commission_shift_reapply: {
        Args: { p_id: string }
        Returns: undefined
      }
      app_commission_shift_revert: {
        Args: {
          p_c: Omit<
            Database["public"]["Tables"]["commissions"]["Row"],
            Database["public"]["Tables"]["commissions"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      app_company_has_active_admin: {
        Args: { p_company: string }
        Returns: boolean
      }
      app_distance_m: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      app_has_role: {
        Args: {
          p_company: string
          p_roles: Database["public"]["Enums"]["app_role"][]
        }
        Returns: boolean
      }
      app_is_admin: { Args: { p_company: string }; Returns: boolean }
      app_is_valid_curp: { Args: { p_curp: string }; Returns: boolean }
      app_my_employee_id: { Args: Record<PropertyKey, never>; Returns: string }
      app_new_pairing_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      app_user_company_id: { Args: Record<PropertyKey, never>; Returns: string }
      fn_absence_report: {
        Args: {
          p_branch_id?: string
          p_employee_id?: string
          p_from: string
          p_to: string
        }
        Returns: {
          branch_id: string
          branch_name: string
          day: string
          employee_code: string
          employee_id: string
          full_name: string
          kind: string
          label: string
          worked: boolean
        }[]
      }
      fn_attach_absence_document: {
        Args: { p_absence_id: string; p_document_path: string }
        Returns: undefined
      }
      fn_attendance_report: {
        Args: {
          p_branch_id?: string
          p_employee_id?: string
          p_from: string
          p_to: string
        }
        Returns: {
          branch_id: string
          branch_name: string
          break_end_at: string
          break_minutes: number
          break_start_at: string
          check_in_at: string
          check_out_at: string
          commission_destination: string
          commission_id: string
          corrections: number
          employee_code: string
          employee_id: string
          full_name: string
          is_late: boolean
          late_minutes: number
          method: Database["public"]["Enums"]["attendance_method"]
          off_schedule: boolean
          special_day: string
          special_label: string
          state: string
          timezone: string
          work_date: string
          worked_minutes: number
        }[]
      }
      fn_attendance_summary: {
        Args: {
          p_branch_id?: string
          p_employee_id?: string
          p_from: string
          p_to: string
        }
        Returns: {
          branch_name: string
          commission_days: number
          days_worked: number
          employee_code: string
          employee_id: string
          full_name: string
          holiday_days: number
          incomplete_count: number
          late_count: number
          late_minutes_total: number
          medical_leave_days: number
          paid_leave_days: number
          unjustified_days: number
          unpaid_leave_days: number
          vacation_days: number
          worked_minutes: number
          worked_special_days: number
        }[]
      }
      fn_cancel_absence: {
        Args: { p_absence_id: string; p_reason?: string }
        Returns: undefined
      }
      fn_cancel_commission: {
        Args: { p_id: string; p_reason: string }
        Returns: string
      }
      fn_cancel_commission_group: {
        Args: { p_group_id: string; p_reason: string }
        Returns: number
      }
      fn_clear_commission_group_shift: {
        Args: { p_group_id: string }
        Returns: number
      }
      fn_clear_commission_shift: { Args: { p_id: string }; Returns: string }
      fn_correct_attendance: {
        Args: {
          p_action: string
          p_employee_id?: string
          p_event_id?: string
          p_event_type?: Database["public"]["Enums"]["attendance_event_type"]
          p_reason: string
          p_timestamp?: string
        }
        Returns: string
      }
      fn_cover_missing_check_ins: {
        Args: {
          p_employee: string
          p_end: string
          p_label: string
          p_start: string
        }
        Returns: number
      }
      fn_create_commission: {
        Args: {
          p_dest_lat: number
          p_dest_lng: number
          p_destination_name: string
          p_employee_id: string
          p_ends_on: string
          p_notes?: string
          p_radius_m: number
          p_starts_on: string
          p_timezone: string
        }
        Returns: string
      }
      fn_create_commission_batch: {
        Args: {
          p_dest_lat: number
          p_dest_lng: number
          p_destination_name: string
          p_employee_ids: string[]
          p_ends_on: string
          p_notes?: string
          p_radius_m: number
          p_starts_on: string
          p_timezone: string
        }
        Returns: Json
      }
      fn_create_company: {
        Args: {
          p_branch_name?: string
          p_legal_name?: string
          p_name: string
          p_timezone?: string
        }
        Returns: string
      }
      fn_create_qr_display: {
        Args: { p_branch_id: string; p_name: string }
        Returns: {
          code_expires_at: string
          display_id: string
          pairing_code: string
        }[]
      }
      fn_daily_attendance: {
        Args: { p_branch_id?: string; p_date: string }
        Returns: {
          branch_id: string
          branch_name: string
          check_in_at: string
          check_in_id: string
          check_in_method: Database["public"]["Enums"]["attendance_method"]
          check_out_at: string
          crosses_midnight: boolean
          employee_code: string
          employee_id: string
          end_time: string
          expected_start: string
          full_name: string
          is_late: boolean
          last_event_at: string
          last_event_type: Database["public"]["Enums"]["attendance_event_type"]
          late_minutes: number
          off_schedule: boolean
          open_incidents: number
          schedule_id: string
          schedule_name: string
          start_time: string
          state: string
          timezone: string
          tolerance_minutes: number
        }[]
      }
      fn_decide_absence: {
        Args: { p_absence_id: string; p_approve: boolean; p_note: string | null }
        Returns: undefined
      }
      fn_decide_attendance_correction: {
        Args: { p_approve: boolean; p_id: string; p_note?: string }
        Returns: string
      }
      fn_detect_missing_check_ins: {
        Args: { p_days?: number }
        Returns: number
      }
      fn_detect_open_shifts: { Args: { p_hours?: number }; Returns: number }
      fn_display_issue_qr: {
        Args: { p_device_token: string }
        Returns: {
          branch_name: string
          display_name: string
          expires_at: string
          qr_id: string
          token: string
          tz: string
        }[]
      }
      fn_employee_curp: { Args: { p_employee_id: string }; Returns: string }
      fn_employee_day_info: {
        Args: { p_date: string; p_employee: string }
        Returns: {
          kind: string
          label: string
        }[]
      }
      fn_holidays_in_range: {
        Args: { p_branch_id: string; p_from: string; p_to: string }
        Returns: {
          holiday_date: string
          name: string
          source: string
        }[]
      }
      fn_import_employees: {
        Args: { p_dry_run?: boolean; p_rows: Json; p_source_name?: string }
        Returns: Json
      }
      fn_issue_qr: {
        Args: { p_branch_id: string }
        Returns: {
          expires_at: string
          qr_id: string
          token: string
        }[]
      }
      fn_jornada_export: {
        Args: {
          p_branch_id?: string
          p_employee_id?: string
          p_from: string
          p_strict?: boolean
          p_to: string
        }
        Returns: Json
      }
      fn_jornada_report: {
        Args: {
          p_branch_id?: string
          p_employee_id?: string
          p_from: string
          p_to: string
        }
        Returns: {
          branch_id: string
          branch_name: string
          break_end_at: string
          break_minutes: number
          break_start_at: string
          check_in_at: string
          check_out_at: string
          commission_destination: string
          commission_id: string
          corrections: number
          curp: string
          employee_code: string
          employee_id: string
          full_name: string
          is_late: boolean
          job_title: string
          late_minutes: number
          method: Database["public"]["Enums"]["attendance_method"]
          modality: string
          off_schedule: boolean
          ordinary_minutes: number
          origin: string
          overtime_minutes: number
          scheduled_minutes: number
          shift_type: string
          special_day: string
          special_label: string
          state: string
          timezone: string
          work_date: string
          worked_minutes: number
        }[]
      }
      fn_link_invited_user: {
        Args: {
          p_employee_id: string
          p_role?: Database["public"]["Enums"]["app_role"]
          p_scope_branch_id?: string
          p_user_id: string
        }
        Returns: undefined
      }
      fn_log_export: {
        Args: {
          p_branch_id?: string
          p_employee_id?: string
          p_format: string
          p_from: string
          p_hash?: string
          p_to: string
        }
        Returns: undefined
      }
      fn_my_attendance_state: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fn_official_holidays: {
        Args: { p_year: number }
        Returns: {
          holiday_date: string
          name: string
        }[]
      }
      fn_pair_qr_display: {
        Args: { p_code: string }
        Returns: {
          branch_name: string
          device_token: string
          display_name: string
        }[]
      }
      fn_register_absence: {
        Args: {
          p_document_path?: string
          p_employee_id: string
          p_end: string
          p_reason: string
          p_start: string
          p_type: Database["public"]["Enums"]["absence_type"]
        }
        Returns: string
      }
      fn_register_alternative_attendance: {
        Args: {
          p_alt_reason: string
          p_employee_id: string
          p_event_type: Database["public"]["Enums"]["attendance_event_type"]
          p_note: string
          p_timestamp: string
        }
        Returns: string
      }
      fn_register_attendance: {
        Args: {
          p_accuracy_m?: number
          p_captured_at?: string
          p_event_type: Database["public"]["Enums"]["attendance_event_type"]
          p_idempotency_key: string
          p_latitude?: number
          p_longitude?: number
          p_qr_token?: string
        }
        Returns: Json
      }
      fn_register_self_as_employee: {
        Args: { p_branch_id?: string; p_employee_code: string }
        Returns: string
      }
      fn_remove_holiday: { Args: { p_holiday_id: string }; Returns: undefined }
      fn_request_absence: {
        Args: {
          p_document_path?: string
          p_end: string
          p_reason: string
          p_start: string
          p_type: Database["public"]["Enums"]["absence_type"]
        }
        Returns: string
      }
      fn_request_attendance_correction: {
        Args: {
          p_event_id?: string
          p_event_type?: Database["public"]["Enums"]["attendance_event_type"]
          p_kind: string
          p_reason: string
          p_timestamp?: string
          p_work_date: string
        }
        Returns: string
      }
      fn_resolve_incident: {
        Args: {
          p_incident_id: string
          p_note: string
          p_status: Database["public"]["Enums"]["incident_status"]
        }
        Returns: undefined
      }
      fn_revoke_qr: { Args: { p_qr_id: string }; Returns: undefined }
      fn_revoke_qr_display: {
        Args: { p_display_id: string }
        Returns: undefined
      }
      fn_set_commission_group_shift: {
        Args: {
          p_break_minutes: number
          p_days: number[]
          p_end_time: string
          p_group_id: string
          p_start_time: string
          p_tolerance_minutes: number
        }
        Returns: number
      }
      fn_set_commission_shift: {
        Args: {
          p_break_minutes: number
          p_days: number[]
          p_end_time: string
          p_id: string
          p_start_time: string
          p_tolerance_minutes: number
        }
        Returns: string
      }
      fn_set_holiday: {
        Args: { p_branch_id: string | null; p_date: string; p_name: string }
        Returns: string
      }
      fn_set_member_role: {
        Args: {
          p_employee_id: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_scope_branch_id?: string
        }
        Returns: undefined
      }
      fn_team_account_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          employee_id: string
        }[]
      }
      fn_update_commission_dates: {
        Args: {
          p_ends_on: string
          p_id: string
          p_reason: string
          p_starts_on: string
        }
        Returns: string
      }
      fn_update_commission_group_dates: {
        Args: {
          p_ends_on: string
          p_group_id: string
          p_reason: string
          p_starts_on: string
        }
        Returns: number
      }
    }
    Enums: {
      absence_status: "pending" | "approved" | "rejected" | "cancelled"
      absence_type:
        | "vacation"
        | "unjustified_absence"
        | "unpaid_leave"
        | "paid_leave"
        | "medical_leave"
      app_role: "admin" | "supervisor" | "collaborator"
      attendance_event_status: "accepted" | "voided"
      attendance_event_type:
        | "check_in"
        | "break_start"
        | "break_end"
        | "check_out"
      attendance_method: "gps" | "qr" | "gps_qr" | "manual" | "remote"
      commission_status: "active" | "cancelled"
      correction_request_status: "pending" | "approved" | "rejected"
      incident_status: "open" | "resolved" | "dismissed"
      record_status: "active" | "inactive"
      registration_method: "gps" | "qr" | "gps_qr"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      absence_status: ["pending", "approved", "rejected", "cancelled"],
      absence_type: [
        "vacation",
        "unjustified_absence",
        "unpaid_leave",
        "paid_leave",
        "medical_leave",
      ],
      app_role: ["admin", "supervisor", "collaborator"],
      attendance_event_status: ["accepted", "voided"],
      attendance_event_type: [
        "check_in",
        "break_start",
        "break_end",
        "check_out",
      ],
      attendance_method: ["gps", "qr", "gps_qr", "manual", "remote"],
      commission_status: ["active", "cancelled"],
      correction_request_status: ["pending", "approved", "rejected"],
      incident_status: ["open", "resolved", "dismissed"],
      record_status: ["active", "inactive"],
      registration_method: ["gps", "qr", "gps_qr"],
    },
  },
} as const

