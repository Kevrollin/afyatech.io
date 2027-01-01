// Generated from the live database with "npm run db:types". Do not edit by hand.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.2'
  }
  'graphql_public': {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      'graphql': {
        Args: { 'extensions'?: Json; 'operationName'?: string; 'query'?: string; 'variables'?: Json }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  'public': {
    Tables: {
      'appointments': {
        Row: {
          'cancel_reason': string | null
          'created_at': string
          'created_by': string | null
          'facility_id': string
          'id': string
          'mother_id': string
          'notes': string | null
          'pregnancy_id': string | null
          'reschedule_count': number
          'scheduled_at': string
          'status': Database['public']['Enums']['appointment_status']
          'type': Database['public']['Enums']['appointment_type']
          'updated_at': string
          'updated_by': string | null
        }
        ComputedFields: never
        Insert: {
          'cancel_reason'?: string | null
          'created_at'?: string
          'created_by'?: string | null
          'facility_id': string
          'id'?: string
          'mother_id': string
          'notes'?: string | null
          'pregnancy_id'?: string | null
          'reschedule_count'?: number
          'scheduled_at': string
          'status'?: Database['public']['Enums']['appointment_status']
          'type'?: Database['public']['Enums']['appointment_type']
          'updated_at'?: string
          'updated_by'?: string | null
        }
        Update: {
          'cancel_reason'?: string | null
          'created_at'?: string
          'created_by'?: string | null
          'facility_id'?: string
          'id'?: string
          'mother_id'?: string
          'notes'?: string | null
          'pregnancy_id'?: string | null
          'reschedule_count'?: number
          'scheduled_at'?: string
          'status'?: Database['public']['Enums']['appointment_status']
          'type'?: Database['public']['Enums']['appointment_type']
          'updated_at'?: string
          'updated_by'?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'appointments_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'appointments_facility_id_fkey'
            columns: ['facility_id']
            isOneToOne: false
            referencedRelation: 'facilities'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'appointments_mother_id_fkey'
            columns: ['mother_id']
            isOneToOne: false
            referencedRelation: 'mothers'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'appointments_pregnancy_id_fkey'
            columns: ['pregnancy_id']
            isOneToOne: false
            referencedRelation: 'pregnancies'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'appointments_updated_by_fkey'
            columns: ['updated_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      'audit_logs': {
        Row: {
          'action': string
          'actor_id': string | null
          'actor_name': string | null
          'actor_role': Database['public']['Enums']['app_role'] | null
          'changed_fields': (string)[] | null
          'created_at': string
          'details': NonNullable<Json>
          'entity': string
          'entity_id': string | null
          'facility_id': string | null
          'id': number
          'mother_id': string | null
        }
        ComputedFields: never
        Insert: {
          'action': string
          'actor_id'?: string | null
          'actor_name'?: string | null
          'actor_role'?: Database['public']['Enums']['app_role'] | null
          'changed_fields'?: (string)[] | null
          'created_at'?: string
          'details'?: NonNullable<Json>
          'entity': string
          'entity_id'?: string | null
          'facility_id'?: string | null
          'id'?: never
          'mother_id'?: string | null
        }
        Update: {
          'action'?: string
          'actor_id'?: string | null
          'actor_name'?: string | null
          'actor_role'?: Database['public']['Enums']['app_role'] | null
          'changed_fields'?: (string)[] | null
          'created_at'?: string
          'details'?: NonNullable<Json>
          'entity'?: string
          'entity_id'?: string | null
          'facility_id'?: string | null
          'id'?: never
          'mother_id'?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'audit_logs_actor_id_fkey'
            columns: ['actor_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'audit_logs_facility_id_fkey'
            columns: ['facility_id']
            isOneToOne: false
            referencedRelation: 'facilities'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'audit_logs_mother_id_fkey'
            columns: ['mother_id']
            isOneToOne: false
            referencedRelation: 'mothers'
            referencedColumns: ['id']
          },
        ]
      }
      'consent_events': {
        Row: {
          'channel': Database['public']['Enums']['consent_channel']
          'created_at': string
          'event_type': Database['public']['Enums']['consent_event_type']
          'id': string
          'message_id': string | null
          'mother_id': string
          'note': string | null
          'recorded_by': string | null
        }
        ComputedFields: never
        Insert: {
          'channel': Database['public']['Enums']['consent_channel']
          'created_at'?: string
          'event_type': Database['public']['Enums']['consent_event_type']
          'id'?: string
          'message_id'?: string | null
          'mother_id': string
          'note'?: string | null
          'recorded_by'?: string | null
        }
        Update: {
          'channel'?: Database['public']['Enums']['consent_channel']
          'created_at'?: string
          'event_type'?: Database['public']['Enums']['consent_event_type']
          'id'?: string
          'message_id'?: string | null
          'mother_id'?: string
          'note'?: string | null
          'recorded_by'?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'consent_events_message_id_fkey'
            columns: ['message_id']
            isOneToOne: false
            referencedRelation: 'message_logs'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'consent_events_mother_id_fkey'
            columns: ['mother_id']
            isOneToOne: false
            referencedRelation: 'mothers'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'consent_events_recorded_by_fkey'
            columns: ['recorded_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      'facilities': {
        Row: {
          'county': string | null
          'created_at': string
          'created_by': string | null
          'id': string
          'location': string | null
          'name': string
          'opening_hours': string | null
          'opening_hours_sw': string | null
          'phone': string | null
          'sms_note_en': string | null
          'sms_note_sw': string | null
          'status': Database['public']['Enums']['record_status']
          'updated_at': string
        }
        ComputedFields: never
        Insert: {
          'county'?: string | null
          'created_at'?: string
          'created_by'?: string | null
          'id'?: string
          'location'?: string | null
          'name': string
          'opening_hours'?: string | null
          'opening_hours_sw'?: string | null
          'phone'?: string | null
          'sms_note_en'?: string | null
          'sms_note_sw'?: string | null
          'status'?: Database['public']['Enums']['record_status']
          'updated_at'?: string
        }
        Update: {
          'county'?: string | null
          'created_at'?: string
          'created_by'?: string | null
          'id'?: string
          'location'?: string | null
          'name'?: string
          'opening_hours'?: string | null
          'opening_hours_sw'?: string | null
          'phone'?: string | null
          'sms_note_en'?: string | null
          'sms_note_sw'?: string | null
          'status'?: Database['public']['Enums']['record_status']
          'updated_at'?: string
        }
        Relationships: [
          {
            foreignKeyName: 'facilities_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      'message_logs': {
        Row: {
          'appointment_id': string | null
          'body': string | null
          'body_erased_at': string | null
          'command': string | null
          'created_at': string
          'delivered_at': string | null
          'direction': Database['public']['Enums']['message_direction']
          'error_message': string | null
          'id': string
          'kind': Database['public']['Enums']['message_kind']
          'language': Database['public']['Enums']['language_code'] | null
          'mother_id': string | null
          'phone': string
          'provider': Database['public']['Enums']['sms_provider']
          'provider_message_id': string | null
          'provider_status': string | null
          'reply_to_id': string | null
          'segments': number | null
          'sent_by': string | null
          'status': Database['public']['Enums']['message_status']
          'template_id': string | null
          'updated_at': string
        }
        ComputedFields: never
        Insert: {
          'appointment_id'?: string | null
          'body'?: string | null
          'body_erased_at'?: string | null
          'command'?: string | null
          'created_at'?: string
          'delivered_at'?: string | null
          'direction': Database['public']['Enums']['message_direction']
          'error_message'?: string | null
          'id'?: string
          'kind': Database['public']['Enums']['message_kind']
          'language'?: Database['public']['Enums']['language_code'] | null
          'mother_id'?: string | null
          'phone': string
          'provider': Database['public']['Enums']['sms_provider']
          'provider_message_id'?: string | null
          'provider_status'?: string | null
          'reply_to_id'?: string | null
          'segments'?: number | null
          'sent_by'?: string | null
          'status': Database['public']['Enums']['message_status']
          'template_id'?: string | null
          'updated_at'?: string
        }
        Update: {
          'appointment_id'?: string | null
          'body'?: string | null
          'body_erased_at'?: string | null
          'command'?: string | null
          'created_at'?: string
          'delivered_at'?: string | null
          'direction'?: Database['public']['Enums']['message_direction']
          'error_message'?: string | null
          'id'?: string
          'kind'?: Database['public']['Enums']['message_kind']
          'language'?: Database['public']['Enums']['language_code'] | null
          'mother_id'?: string | null
          'phone'?: string
          'provider'?: Database['public']['Enums']['sms_provider']
          'provider_message_id'?: string | null
          'provider_status'?: string | null
          'reply_to_id'?: string | null
          'segments'?: number | null
          'sent_by'?: string | null
          'status'?: Database['public']['Enums']['message_status']
          'template_id'?: string | null
          'updated_at'?: string
        }
        Relationships: [
          {
            foreignKeyName: 'message_logs_appointment_id_fkey'
            columns: ['appointment_id']
            isOneToOne: false
            referencedRelation: 'appointments'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'message_logs_mother_id_fkey'
            columns: ['mother_id']
            isOneToOne: false
            referencedRelation: 'mothers'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'message_logs_reply_to_id_fkey'
            columns: ['reply_to_id']
            isOneToOne: false
            referencedRelation: 'message_logs'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'message_logs_sent_by_fkey'
            columns: ['sent_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'message_logs_template_id_fkey'
            columns: ['template_id']
            isOneToOne: false
            referencedRelation: 'message_templates'
            referencedColumns: ['id']
          },
        ]
      }
      'message_templates': {
        Row: {
          'body': string
          'category': Database['public']['Enums']['content_category']
          'created_at': string
          'created_by': string | null
          'id': string
          'is_published': boolean
          'key': string
          'language': Database['public']['Enums']['language_code']
          'review_note': string | null
          'review_status': Database['public']['Enums']['review_status']
          'reviewed_at': string | null
          'reviewed_by': string | null
          'sort_order': number
          'submitted_at': string | null
          'title': string
          'updated_at': string
          'updated_by': string | null
        }
        ComputedFields: never
        Insert: {
          'body': string
          'category': Database['public']['Enums']['content_category']
          'created_at'?: string
          'created_by'?: string | null
          'id'?: string
          'is_published'?: boolean
          'key': string
          'language': Database['public']['Enums']['language_code']
          'review_note'?: string | null
          'review_status'?: Database['public']['Enums']['review_status']
          'reviewed_at'?: string | null
          'reviewed_by'?: string | null
          'sort_order'?: number
          'submitted_at'?: string | null
          'title': string
          'updated_at'?: string
          'updated_by'?: string | null
        }
        Update: {
          'body'?: string
          'category'?: Database['public']['Enums']['content_category']
          'created_at'?: string
          'created_by'?: string | null
          'id'?: string
          'is_published'?: boolean
          'key'?: string
          'language'?: Database['public']['Enums']['language_code']
          'review_note'?: string | null
          'review_status'?: Database['public']['Enums']['review_status']
          'reviewed_at'?: string | null
          'reviewed_by'?: string | null
          'sort_order'?: number
          'submitted_at'?: string | null
          'title'?: string
          'updated_at'?: string
          'updated_by'?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'message_templates_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'message_templates_reviewed_by_fkey'
            columns: ['reviewed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'message_templates_updated_by_fkey'
            columns: ['updated_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      'mothers': {
        Row: {
          'consent_status': Database['public']['Enums']['consent_status']
          'consent_updated_at': string | null
          'created_at': string
          'facility_id': string
          'full_name': string
          'id': string
          'phone': string
          'preferred_language': Database['public']['Enums']['language_code']
          'registered_by': string | null
          'status': Database['public']['Enums']['record_status']
          'updated_at': string
        }
        ComputedFields: never
        Insert: {
          'consent_status'?: Database['public']['Enums']['consent_status']
          'consent_updated_at'?: string | null
          'created_at'?: string
          'facility_id': string
          'full_name': string
          'id'?: string
          'phone': string
          'preferred_language'?: Database['public']['Enums']['language_code']
          'registered_by'?: string | null
          'status'?: Database['public']['Enums']['record_status']
          'updated_at'?: string
        }
        Update: {
          'consent_status'?: Database['public']['Enums']['consent_status']
          'consent_updated_at'?: string | null
          'created_at'?: string
          'facility_id'?: string
          'full_name'?: string
          'id'?: string
          'phone'?: string
          'preferred_language'?: Database['public']['Enums']['language_code']
          'registered_by'?: string | null
          'status'?: Database['public']['Enums']['record_status']
          'updated_at'?: string
        }
        Relationships: [
          {
            foreignKeyName: 'mothers_facility_id_fkey'
            columns: ['facility_id']
            isOneToOne: false
            referencedRelation: 'facilities'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'mothers_registered_by_fkey'
            columns: ['registered_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      'pregnancies': {
        Row: {
          'created_at': string
          'due_date': string
          'due_date_basis': Database['public']['Enums']['due_date_basis']
          'ended_on': string | null
          'id': string
          'lmp_date': string | null
          'mother_id': string
          'recorded_by': string | null
          'status': Database['public']['Enums']['pregnancy_status']
          'updated_at': string
        }
        ComputedFields: never
        Insert: {
          'created_at'?: string
          'due_date': string
          'due_date_basis': Database['public']['Enums']['due_date_basis']
          'ended_on'?: string | null
          'id'?: string
          'lmp_date'?: string | null
          'mother_id': string
          'recorded_by'?: string | null
          'status'?: Database['public']['Enums']['pregnancy_status']
          'updated_at'?: string
        }
        Update: {
          'created_at'?: string
          'due_date'?: string
          'due_date_basis'?: Database['public']['Enums']['due_date_basis']
          'ended_on'?: string | null
          'id'?: string
          'lmp_date'?: string | null
          'mother_id'?: string
          'recorded_by'?: string | null
          'status'?: Database['public']['Enums']['pregnancy_status']
          'updated_at'?: string
        }
        Relationships: [
          {
            foreignKeyName: 'pregnancies_mother_id_fkey'
            columns: ['mother_id']
            isOneToOne: false
            referencedRelation: 'mothers'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pregnancies_recorded_by_fkey'
            columns: ['recorded_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      'profiles': {
        Row: {
          'created_at': string
          'created_by': string | null
          'email': string
          'facility_id': string | null
          'full_name': string
          'id': string
          'must_change_password': boolean
          'role': Database['public']['Enums']['app_role']
          'status': Database['public']['Enums']['account_status']
          'updated_at': string
        }
        ComputedFields: never
        Insert: {
          'created_at'?: string
          'created_by'?: string | null
          'email': string
          'facility_id'?: string | null
          'full_name': string
          'id': string
          'must_change_password'?: boolean
          'role'?: Database['public']['Enums']['app_role']
          'status'?: Database['public']['Enums']['account_status']
          'updated_at'?: string
        }
        Update: {
          'created_at'?: string
          'created_by'?: string | null
          'email'?: string
          'facility_id'?: string | null
          'full_name'?: string
          'id'?: string
          'must_change_password'?: boolean
          'role'?: Database['public']['Enums']['app_role']
          'status'?: Database['public']['Enums']['account_status']
          'updated_at'?: string
        }
        Relationships: [
          {
            foreignKeyName: 'profiles_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'profiles_facility_id_fkey'
            columns: ['facility_id']
            isOneToOne: false
            referencedRelation: 'facilities'
            referencedColumns: ['id']
          },
        ]
      }
      'reminder_runs': {
        Row: {
          'claimed': number
          'error': string | null
          'failed': number
          'finished_at': string | null
          'id': string
          'retried': number
          'sent': number
          'simulated': number
          'skipped': number
          'started_at': string
          'started_by': string | null
          'trigger': string
        }
        ComputedFields: never
        Insert: {
          'claimed'?: number
          'error'?: string | null
          'failed'?: number
          'finished_at'?: string | null
          'id'?: string
          'retried'?: number
          'sent'?: number
          'simulated'?: number
          'skipped'?: number
          'started_at'?: string
          'started_by'?: string | null
          'trigger': string
        }
        Update: {
          'claimed'?: number
          'error'?: string | null
          'failed'?: number
          'finished_at'?: string | null
          'id'?: string
          'retried'?: number
          'sent'?: number
          'simulated'?: number
          'skipped'?: number
          'started_at'?: string
          'started_by'?: string | null
          'trigger'?: string
        }
        Relationships: [
          {
            foreignKeyName: 'reminder_runs_started_by_fkey'
            columns: ['started_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      'scheduled_messages': {
        Row: {
          'appointment_id': string
          'appointment_time': string
          'attempts': number
          'created_at': string
          'id': string
          'idempotency_key': string
          'last_attempt_at': string | null
          'locked_at': string | null
          'message_id': string | null
          'mother_id': string
          'outcome_reason': string | null
          'processed_at': string | null
          'scheduled_for': string
          'sequence': number
          'status': Database['public']['Enums']['reminder_status']
          'updated_at': string
        }
        ComputedFields: never
        Insert: {
          'appointment_id': string
          'appointment_time': string
          'attempts'?: number
          'created_at'?: string
          'id'?: string
          'idempotency_key': string
          'last_attempt_at'?: string | null
          'locked_at'?: string | null
          'message_id'?: string | null
          'mother_id': string
          'outcome_reason'?: string | null
          'processed_at'?: string | null
          'scheduled_for': string
          'sequence'?: number
          'status'?: Database['public']['Enums']['reminder_status']
          'updated_at'?: string
        }
        Update: {
          'appointment_id'?: string
          'appointment_time'?: string
          'attempts'?: number
          'created_at'?: string
          'id'?: string
          'idempotency_key'?: string
          'last_attempt_at'?: string | null
          'locked_at'?: string | null
          'message_id'?: string | null
          'mother_id'?: string
          'outcome_reason'?: string | null
          'processed_at'?: string | null
          'scheduled_for'?: string
          'sequence'?: number
          'status'?: Database['public']['Enums']['reminder_status']
          'updated_at'?: string
        }
        Relationships: [
          {
            foreignKeyName: 'scheduled_messages_appointment_id_fkey'
            columns: ['appointment_id']
            isOneToOne: false
            referencedRelation: 'appointments'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'scheduled_messages_message_id_fkey'
            columns: ['message_id']
            isOneToOne: false
            referencedRelation: 'message_logs'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'scheduled_messages_mother_id_fkey'
            columns: ['mother_id']
            isOneToOne: false
            referencedRelation: 'mothers'
            referencedColumns: ['id']
          },
        ]
      }
      'sms_sessions': {
        Row: {
          'created_at': string
          'expires_at': string
          'last_education_key': string | null
          'mother_id': string | null
          'phone': string
          'state': string
          'updated_at': string
        }
        ComputedFields: never
        Insert: {
          'created_at'?: string
          'expires_at': string
          'last_education_key'?: string | null
          'mother_id'?: string | null
          'phone': string
          'state'?: string
          'updated_at'?: string
        }
        Update: {
          'created_at'?: string
          'expires_at'?: string
          'last_education_key'?: string | null
          'mother_id'?: string | null
          'phone'?: string
          'state'?: string
          'updated_at'?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sms_sessions_mother_id_fkey'
            columns: ['mother_id']
            isOneToOne: false
            referencedRelation: 'mothers'
            referencedColumns: ['id']
          },
        ]
      }
      'system_settings': {
        Row: {
          'default_language': Database['public']['Enums']['language_code']
          'demo_mode': boolean
          'id': boolean
          'max_send_attempts': number
          'message_retention_days': number
          'reminder_lead_hours': number
          'reminders_enabled': boolean
          'second_reminder_lead_hours': number | null
          'send_window_end': string
          'send_window_start': string
          'timezone': string
          'updated_at': string
          'updated_by': string | null
        }
        ComputedFields: never
        Insert: {
          'default_language'?: Database['public']['Enums']['language_code']
          'demo_mode'?: boolean
          'id'?: boolean
          'max_send_attempts'?: number
          'message_retention_days'?: number
          'reminder_lead_hours'?: number
          'reminders_enabled'?: boolean
          'second_reminder_lead_hours'?: number | null
          'send_window_end'?: string
          'send_window_start'?: string
          'timezone'?: string
          'updated_at'?: string
          'updated_by'?: string | null
        }
        Update: {
          'default_language'?: Database['public']['Enums']['language_code']
          'demo_mode'?: boolean
          'id'?: boolean
          'max_send_attempts'?: number
          'message_retention_days'?: number
          'reminder_lead_hours'?: number
          'reminders_enabled'?: boolean
          'second_reminder_lead_hours'?: number | null
          'send_window_end'?: string
          'send_window_start'?: string
          'timezone'?: string
          'updated_at'?: string
          'updated_by'?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'system_settings_updated_by_fkey'
            columns: ['updated_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      'webhook_events': {
        Row: {
          'dedupe_key': string
          'duplicate_count': number
          'error': string | null
          'event_type': Database['public']['Enums']['webhook_event_type']
          'id': string
          'message_id': string | null
          'payload': NonNullable<Json>
          'processed_at': string | null
          'provider': Database['public']['Enums']['sms_provider']
          'provider_event_id': string | null
          'received_at': string
          'status': Database['public']['Enums']['webhook_event_status']
        }
        ComputedFields: never
        Insert: {
          'dedupe_key': string
          'duplicate_count'?: number
          'error'?: string | null
          'event_type': Database['public']['Enums']['webhook_event_type']
          'id'?: string
          'message_id'?: string | null
          'payload'?: NonNullable<Json>
          'processed_at'?: string | null
          'provider': Database['public']['Enums']['sms_provider']
          'provider_event_id'?: string | null
          'received_at'?: string
          'status'?: Database['public']['Enums']['webhook_event_status']
        }
        Update: {
          'dedupe_key'?: string
          'duplicate_count'?: number
          'error'?: string | null
          'event_type'?: Database['public']['Enums']['webhook_event_type']
          'id'?: string
          'message_id'?: string | null
          'payload'?: NonNullable<Json>
          'processed_at'?: string | null
          'provider'?: Database['public']['Enums']['sms_provider']
          'provider_event_id'?: string | null
          'received_at'?: string
          'status'?: Database['public']['Enums']['webhook_event_status']
        }
        Relationships: [
          {
            foreignKeyName: 'webhook_events_message_id_fkey'
            columns: ['message_id']
            isOneToOne: false
            referencedRelation: 'message_logs'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      'apply_delivery_report': {
        Args: {
          'p_error_message'?: string
          'p_payload'?: Json
          'p_provider': Database['public']['Enums']['sms_provider']
          'p_provider_message_id': string
          'p_provider_status': string
          'p_status': Database['public']['Enums']['message_status']
        }
        Returns: {
          'is_new': boolean
          'matched': boolean
        }[]
      }
      'claim_due_reminders': {
        Args: { 'p_limit'?: number; 'p_reminder_id'?: string }
        Returns: {
          'appointment_id': string
          'appointment_status': Database['public']['Enums']['appointment_status']
          'appointment_time': string
          'attempts': number
          'consent_status': Database['public']['Enums']['consent_status']
          'facility_location': string
          'facility_name': string
          'facility_phone': string
          'mother_id': string
          'mother_status': Database['public']['Enums']['record_status']
          'phone': string
          'preferred_language': Database['public']['Enums']['language_code']
          'reminder_id': string
          'visit_unchanged': boolean
        }[]
      }
      'dashboard_summary': { Args: Record<PropertyKey, never>; Returns: Json }
      'finish_reminder': {
        Args: {
          'p_message_id'?: string
          'p_reason'?: string
          'p_reminder_id': string
          'p_retry_at'?: string
          'p_status': Database['public']['Enums']['reminder_status']
        }
        Returns: boolean
      }
      'record_send_result': {
        Args: {
          'p_error_message'?: string
          'p_message_id': string
          'p_provider_message_id'?: string
          'p_provider_status'?: string
          'p_status': Database['public']['Enums']['message_status']
        }
        Returns: Database['public']['Enums']['message_status']
      }
      'register_inbound_sms': {
        Args: {
          'p_body': string
          'p_command': string
          'p_dedupe_key': string
          'p_payload'?: Json
          'p_phone': string
          'p_provider': Database['public']['Enums']['sms_provider']
          'p_provider_message_id': string
          'p_sent_by'?: string
        }
        Returns: {
          'event_id': string
          'is_new': boolean
          'message_id': string
          'mother_id': string
          'recent_count': number
        }[]
      }
      'register_mother': {
        Args: {
          'p_consent_given': boolean
          'p_consent_note'?: string
          'p_due_date'?: string
          'p_due_date_basis'?: Database['public']['Enums']['due_date_basis']
          'p_facility_id': string
          'p_full_name': string
          'p_lmp_date'?: string
          'p_phone': string
          'p_preferred_language': Database['public']['Enums']['language_code']
        }
        Returns: string
      }
      'report_summary': { Args: { 'p_facility_id'?: string; 'p_from': string; 'p_to': string }; Returns: Json }
      'scheduler_status': { Args: Record<PropertyKey, never>; Returns: Json }
    }
    Enums: {
      'account_status': 'active' | 'suspended'
      'app_role': 'admin' | 'health_worker' | 'content_reviewer'
      'appointment_status': 'scheduled' | 'completed' | 'missed' | 'cancelled'
      'appointment_type': 'antenatal_visit' | 'ultrasound' | 'laboratory' | 'vaccination' | 'postnatal_visit' | 'other'
      'consent_channel': 'dashboard' | 'sms'
      'consent_event_type': 'opt_in' | 'decline' | 'opt_out' | 'reactivation_requested' | 'reactivation_confirmed'
      'consent_status': 'not_recorded' | 'opted_in' | 'declined' | 'opted_out'
      'content_category':
        | 'antenatal_care'
        | 'pregnancy_education'
        | 'maternal_wellbeing'
        | 'warning_signs'
        | 'referral_information'
        | 'facility_information'
        | 'appointment_reminder'
      'due_date_basis': 'lmp' | 'ultrasound' | 'facility_record'
      'language_code': 'en' | 'sw'
      'message_direction': 'inbound' | 'outbound'
      'message_kind': 'command' | 'reply' | 'reminder' | 'staff_message'
      'message_status':
        | 'received'
        | 'queued'
        | 'submitted'
        | 'sent'
        | 'delivered'
        | 'failed'
        | 'unknown'
        | 'simulated'
        | 'blocked'
      'pregnancy_status': 'active' | 'completed' | 'ended'
      'record_status': 'active' | 'inactive'
      'reminder_status': 'pending' | 'processing' | 'sent' | 'simulated' | 'failed' | 'skipped' | 'cancelled'
      'review_status': 'draft' | 'pending_review' | 'changes_requested' | 'demo_approved' | 'approved'
      'sms_provider': 'simulator' | 'africastalking'
      'webhook_event_status': 'received' | 'processed' | 'failed' | 'rejected'
      'webhook_event_type': 'incoming_sms' | 'delivery_report'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  } ? keyof (
      & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
      & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views']
    )
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals } ? (
    & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views']
  )[TableName] extends {
    Row: infer R
  } ? R
  : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    } ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  } ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
    Insert: infer I
  } ? I
  : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    } ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  } ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
    Update: infer U
  } ? U
  : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    } ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  } ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  } ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  'graphql_public': {
    Enums: {},
  },
  'public': {
    Enums: {
      'account_status': ['active', 'suspended'],
      'app_role': ['admin', 'health_worker', 'content_reviewer'],
      'appointment_status': ['scheduled', 'completed', 'missed', 'cancelled'],
      'appointment_type': ['antenatal_visit', 'ultrasound', 'laboratory', 'vaccination', 'postnatal_visit', 'other'],
      'consent_channel': ['dashboard', 'sms'],
      'consent_event_type': ['opt_in', 'decline', 'opt_out', 'reactivation_requested', 'reactivation_confirmed'],
      'consent_status': ['not_recorded', 'opted_in', 'declined', 'opted_out'],
      'content_category': [
        'antenatal_care',
        'pregnancy_education',
        'maternal_wellbeing',
        'warning_signs',
        'referral_information',
        'facility_information',
        'appointment_reminder',
      ],
      'due_date_basis': ['lmp', 'ultrasound', 'facility_record'],
      'language_code': ['en', 'sw'],
      'message_direction': ['inbound', 'outbound'],
      'message_kind': ['command', 'reply', 'reminder', 'staff_message'],
      'message_status': [
        'received',
        'queued',
        'submitted',
        'sent',
        'delivered',
        'failed',
        'unknown',
        'simulated',
        'blocked',
      ],
      'pregnancy_status': ['active', 'completed', 'ended'],
      'record_status': ['active', 'inactive'],
      'reminder_status': ['pending', 'processing', 'sent', 'simulated', 'failed', 'skipped', 'cancelled'],
      'review_status': ['draft', 'pending_review', 'changes_requested', 'demo_approved', 'approved'],
      'sms_provider': ['simulator', 'africastalking'],
      'webhook_event_status': ['received', 'processed', 'failed', 'rejected'],
      'webhook_event_type': ['incoming_sms', 'delivery_report'],
    },
  },
} as const
