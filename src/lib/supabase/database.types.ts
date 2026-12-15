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
      attendance_events: {
        Row: {
          accuracy_m: number | null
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
          qr_token_id: string | null
          reason: string | null
          seq: number
          server_timestamp: string
          status: Database["public"]["Enums"]["attendance_event_status"]
          timezone: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          accuracy_m?: number | null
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
          qr_token_id?: string | null
          reason?: string | null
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
          qr_token_id?: string | null
          reason?: string | null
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
          id: string
          notes: string | null
          radius_m: number
          shift: Json | null
          starts_on: string
          status: Database["public"]["Enums"]["commission_status"]
          timezone: string
        }
        ComputedFields: never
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
          gps_max_accuracy_m: number
          gps_tolerance_m: number
          id: string
          legal_name: string | null
          name: string
          qr_ttl_seconds: number
          registration_method: Database["public"]["Enums"]["registration_method"]
          status: Database["public"]["Enums"]["record_status"]
          tax_id: string | null
          timezone_default: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          gps_max_accuracy_m?: number
          gps_tolerance_m?: number
          id?: string
          legal_name?: string | null
          name: string
          qr_ttl_seconds?: number
          registration_method?: Database["public"]["Enums"]["registration_method"]
          status?: Database["public"]["Enums"]["record_status"]
          tax_id?: string | null
          timezone_default?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          gps_max_accuracy_m?: number
          gps_tolerance_m?: number
          id?: string
          legal_name?: string | null
          name?: string
          qr_ttl_seconds?: number
          registration_method?: Database["public"]["Enums"]["registration_method"]
          status?: Database["public"]["Enums"]["record_status"]
          tax_id?: string | null
          timezone_default?: string
          updated_at?: string
        }
        Relationships: []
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
          deactivated_at: string | null
          email: string | null
          employee_code: string
          full_name: string
          id: string
          status: Database["public"]["Enums"]["record_status"]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          branch_id: string
          company_id: string
          created_at?: string
          deactivated_at?: string | null
          email?: string | null
          employee_code: string
          full_name: string
          id?: string
          status?: Database["public"]["Enums"]["record_status"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          branch_id?: string
          company_id?: string
          created_at?: string
          deactivated_at?: string | null
          email?: string | null
          employee_code?: string
          full_name?: string
          id?: string
          status?: Database["public"]["Enums"]["record_status"]
          updated_at?: string
          user_id?: string | null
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
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: "absences_employee_id_company_id_fkey"
            columns: ["employee_id", "company_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id", "company_id"]
          },
        ]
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
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: "branch_holidays_branch_id_company_id_fkey"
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
          start_time: string
          tolerance_minutes: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          branch_id?: string | null
          break_minutes?: number
          company_id: string
          created_at?: string
          crosses_midnight?: boolean | null
          days_of_week?: number[]
          end_time: string
          id?: string
          is_special?: boolean
          name: string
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
          crosses_midnight?: boolean | null
          days_of_week?: number[]
          end_time?: string
          id?: string
          is_special?: boolean
          name?: string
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
      app_can_supervise_branch: {
        Args: { p_branch: string; p_company: string }
        Returns: boolean
      }
      app_can_supervise_employee: {
        Args: { p_company: string; p_employee: string }
        Returns: boolean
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
      app_my_employee_id: { Args: never; Returns: string }
      app_user_company_id: { Args: never; Returns: string }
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
      fn_cancel_commission: {
        Args: { p_id: string; p_reason: string }
        Returns: string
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
      fn_clear_commission_shift: {
        Args: { p_id: string }
        Returns: string
      }
      fn_update_commission_dates: {
        Args: { p_ends_on: string; p_id: string; p_reason: string; p_starts_on: string }
        Returns: string
      }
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
      fn_official_holidays: {
        Args: { p_year: number }
        Returns: { holiday_date: string; name: string }[]
      }
      fn_holidays_in_range: {
        Args: { p_branch_id: string; p_from: string; p_to: string }
        Returns: { holiday_date: string; name: string; source: string }[]
      }
      fn_set_holiday: {
        Args: { p_branch_id: string | null; p_date: string; p_name: string }
        Returns: string
      }
      fn_remove_holiday: { Args: { p_holiday_id: string }; Returns: undefined }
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
      fn_decide_absence: {
        Args: { p_absence_id: string; p_approve: boolean; p_note: string | null }
        Returns: undefined
      }
      fn_cancel_absence: { Args: { p_absence_id: string; p_reason?: string }; Returns: undefined }
      fn_attach_absence_document: {
        Args: { p_absence_id: string; p_document_path: string }
        Returns: undefined
      }
      fn_absence_report: {
        Args: { p_branch_id?: string; p_employee_id?: string; p_from: string; p_to: string }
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
      fn_create_company: {
        Args: {
          p_branch_name?: string
          p_legal_name?: string
          p_name: string
          p_timezone?: string
        }
        Returns: string
      }
      fn_attendance_report: {
        Args: { p_branch_id?: string; p_employee_id?: string; p_from: string; p_to: string }
        Returns: {
          branch_id: string
          branch_name: string
          break_end_at: string
          break_minutes: number
          break_start_at: string
          check_in_at: string
          check_out_at: string
          corrections: number
          employee_code: string
          employee_id: string
          full_name: string
          is_late: boolean
          late_minutes: number
          method: Database["public"]["Enums"]["attendance_method"]
          state: string
          timezone: string
          work_date: string
          worked_minutes: number
          special_day: string | null
          special_label: string | null
          off_schedule: boolean
          commission_id: string | null
          commission_destination: string | null
        }[]
      }
      fn_attendance_summary: {
        Args: { p_branch_id?: string; p_employee_id?: string; p_from: string; p_to: string }
        Returns: {
          branch_name: string
          days_worked: number
          employee_code: string
          employee_id: string
          full_name: string
          incomplete_count: number
          late_count: number
          late_minutes_total: number
          worked_minutes: number
          vacation_days: number
          paid_leave_days: number
          unpaid_leave_days: number
          medical_leave_days: number
          unjustified_days: number
          holiday_days: number
          worked_special_days: number
          commission_days: number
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
      fn_detect_missing_check_ins: { Args: { p_days?: number }; Returns: number }
      fn_detect_open_shifts: { Args: { p_hours?: number }; Returns: number }
      fn_create_qr_display: {
        Args: { p_branch_id: string; p_name: string }
        Returns: {
          code_expires_at: string
          display_id: string
          pairing_code: string
        }[]
      }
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
      fn_pair_qr_display: {
        Args: { p_code: string }
        Returns: {
          branch_name: string
          device_token: string
          display_name: string
        }[]
      }
      fn_revoke_qr_display: { Args: { p_display_id: string }; Returns: undefined }
      fn_issue_qr: {
        Args: { p_branch_id: string }
        Returns: {
          expires_at: string
          qr_id: string
          token: string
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
      fn_my_attendance_state: { Args: never; Returns: Json }
      fn_register_self_as_employee: {
        Args: { p_branch_id?: string; p_employee_code: string }
        Returns: string
      }
      fn_register_attendance: {
        Args: {
          p_accuracy_m?: number
          p_event_type: Database["public"]["Enums"]["attendance_event_type"]
          p_idempotency_key: string
          p_latitude?: number
          p_longitude?: number
          p_qr_token?: string
        }
        Returns: Json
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
      fn_set_member_role: {
        Args: {
          p_employee_id: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_scope_branch_id?: string
        }
        Returns: undefined
      }
      fn_team_account_status: {
        Args: never
        Returns: {
          account_status: string
          employee_id: string
        }[]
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
      attendance_method: "gps" | "qr" | "gps_qr" | "manual"
      commission_status: "active" | "cancelled"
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
      absence_type: ["vacation", "unjustified_absence", "unpaid_leave", "paid_leave", "medical_leave"],
      app_role: ["admin", "supervisor", "collaborator"],
      attendance_event_status: ["accepted", "voided"],
      attendance_event_type: [
        "check_in",
        "break_start",
        "break_end",
        "check_out",
      ],
      attendance_method: ["gps", "qr", "gps_qr", "manual"],
      commission_status: ["active", "cancelled"],
      incident_status: ["open", "resolved", "dismissed"],
      record_status: ["active", "inactive"],
      registration_method: ["gps", "qr", "gps_qr"],
    },
  },
} as const
