export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      leadership_draft: {Row:{id:number;content:Json;updated_at:string};Insert:{id:number;content:Json;updated_at?:string};Update:{content?:Json;updated_at?:string};Relationships:[]}
      leadership_public: {Row:{id:number;content:Json;published_at:string};Insert:never;Update:never;Relationships:[]}

      session_publications: {Row:{session_id:string;public_title:string;published:boolean;updated_by:string;updated_at:string};Insert:never;Update:never;Relationships:[]}

      stripe_subscriptions: {Row:{id:string;student_id:string;plan_id:string;first_month:string;amount_sen:number;price_id:string;session_id:string|null;subscription_id:string|null;customer_id:string|null;state:string;created_at:string};Insert:never;Update:never;Relationships:[]}
      stripe_recurring_periods: {Row:{id:string;reservation_id:string;billing_month:string;invoice_id:string;payment_intent_id:string;amount_sen:number;paid_at:string;state:string};Insert:never;Update:never;Relationships:[]}
      stripe_orders: {
        Row: {id:string;student_id:string;plan_id:string;billing_month:string;amount_sen:number;state:string;price_id:string;session_id:string|null;payment_intent_id:string|null;created_at:string;paid_at:string|null}
        Insert: never
        Update: never
        Relationships: []
      }

      notifications: {
        Row: {
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          message: string
          read_at: string | null
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key: string
          id?: string
          kind: string
          message: string
          read_at?: string | null
          recipient_id: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
          id?: string
          kind?: string
          message?: string
          read_at?: string | null
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          recipient_id: string
          reminders: boolean
        }
        ComputedFields: never
        Insert: {
          recipient_id: string
          reminders?: boolean
        }
        Update: {
          recipient_id?: string
          reminders?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          capacity: number
          class_id: string
          created_at: string
          created_by: string
          description: string
          ends_at: string
          id: string
          kind: string
          participation: string
          registration_closes_at: string
          starts_at: string
          status: string
          team_limit: number
          title: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          class_id: string
          created_at?: string
          created_by: string
          description: string
          ends_at: string
          id?: string
          kind: string
          participation: string
          registration_closes_at: string
          starts_at: string
          status?: string
          team_limit: number
          title: string
        }
        Update: {
          capacity?: number
          class_id?: string
          created_at?: string
          created_by?: string
          description?: string
          ends_at?: string
          id?: string
          kind?: string
          participation?: string
          registration_closes_at?: string
          starts_at?: string
          status?: string
          team_limit?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ctf_entries: {
        Row: {
          alias: string
          created_at: string
          created_by: string
          event_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          alias: string
          created_at?: string
          created_by: string
          event_id: string
          id?: string
        }
        Update: {
          alias?: string
          created_at?: string
          created_by?: string
          event_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ctf_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ctf_entries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          entry_id: string
          event_id: string
          registered_at: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          entry_id: string
          event_id: string
          registered_at?: string
          student_id: string
        }
        Update: {
          entry_id?: string
          event_id?: string
          registered_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_entry_id_event_id_fkey"
            columns: ["entry_id", "event_id"]
            isOneToOne: false
            referencedRelation: "ctf_entries"
            referencedColumns: ["id", "event_id"]
          },
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          category: string
          created_at: string
          description: string
          event_id: string
          has_hint: boolean
          hint_penalty: number
          id: string
          points: number
          title: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          event_id: string
          has_hint: boolean
          hint_penalty: number
          id?: string
          points: number
          title: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          event_id?: string
          has_hint?: boolean
          hint_penalty?: number
          id?: string
          points?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenges_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_audit: {
        Row: {
          actor_id: string
          created_at: string
          event: string
          event_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          event: string
          event_id: string
          id?: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          event?: string
          event_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_audit_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_audit: {
        Row: {
          actor_id: string
          class_id: string
          created_at: string
          event: string
          id: string
          subject_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          class_id: string
          created_at?: string
          event: string
          id?: string
          subject_id: string
        }
        Update: {
          actor_id?: string
          class_id?: string
          created_at?: string
          event?: string
          id?: string
          subject_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_audit_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_results: {
        Row: {
          feedback: string
          passed: boolean
          reviewed_at: string
          reviewed_by: string | null
          score: number
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          feedback: string
          passed: boolean
          reviewed_at?: string
          reviewed_by?: string | null
          score: number
          submission_id: string
        }
        Update: {
          feedback?: string
          passed?: boolean
          reviewed_at?: string
          reviewed_by?: string | null
          score?: number
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_results_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_results_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "assessment_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_submissions: {
        Row: {
          answer: string
          assessment_id: string
          attempt_no: number
          class_id: string
          evidence: string
          id: string
          student_id: string
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          assessment_id: string
          attempt_no: number
          class_id: string
          evidence: string
          id: string
          student_id: string
          submitted_at?: string
        }
        Update: {
          answer?: string
          assessment_id?: string
          attempt_no?: number
          class_id?: string
          evidence?: string
          id?: string
          student_id?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_submissions_assessment_id_class_id_fkey"
            columns: ["assessment_id", "class_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id", "class_id"]
          },
          {
            foreignKeyName: "assessment_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assessments: {
        Row: {
          class_id: string
          created_at: string
          created_by: string
          id: string
          instructions: string
          mandatory: boolean
          max_attempts: number
          mode: string
          pass_score: number
          published: boolean
          title: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          created_by: string
          id?: string
          instructions: string
          mandatory: boolean
          max_attempts: number
          mode: string
          pass_score: number
          published: boolean
          title: string
        }
        Update: {
          class_id?: string
          created_at?: string
          created_by?: string
          id?: string
          instructions?: string
          mandatory?: boolean
          max_attempts?: number
          mode?: string
          pass_score?: number
          published?: boolean
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_rules: {
        Row: {
          attendance_percent: number
          class_id: string
          progress_percent: number
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          attendance_percent: number
          class_id: string
          progress_percent: number
          updated_at?: string
          updated_by: string
        }
        Update: {
          attendance_percent?: number
          class_id?: string
          progress_percent?: number
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificate_rules_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: true
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificate_rules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      certificates: {
        Row: {
          attendance_percent: number
          class_id: string
          id: string
          issued_at: string
          issued_by: string
          mandatory_passed: number
          mandatory_required: number
          progress_percent: number
          required_attendance: number
          required_progress: number
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          student_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          attendance_percent: number
          class_id: string
          id?: string
          issued_at?: string
          issued_by: string
          mandatory_passed: number
          mandatory_required: number
          progress_percent: number
          required_attendance: number
          required_progress: number
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          student_id: string
          title: string
        }
        Update: {
          attendance_percent?: number
          class_id?: string
          id?: string
          issued_at?: string
          issued_by?: string
          mandatory_passed?: number
          mandatory_required?: number
          progress_percent?: number
          required_attendance?: number
          required_progress?: number
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          student_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificates_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_assignments: {
        Row: {
          archived_at: string | null
          class_id: string
          created_by: string
          due_at: string | null
          id: string
          instructions: string
          kind: string
          max_attempts: number
          published: boolean
          revision: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          class_id: string
          created_by: string
          due_at?: string | null
          id?: string
          instructions: string
          kind: string
          max_attempts: number
          published?: boolean
          revision?: number
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          class_id?: string
          created_by?: string
          due_at?: string | null
          id?: string
          instructions?: string
          kind?: string
          max_attempts?: number
          published?: boolean
          revision?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lab_assignments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_assignments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_attempts: {
        Row: {
          attempt_no: number
          class_id: string
          created_at: string
          evidence: string | null
          id: string
          lab_id: string
          status: string
          student_id: string
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_no: number
          class_id: string
          created_at?: string
          evidence?: string | null
          id?: string
          lab_id: string
          status?: string
          student_id: string
          submitted_at?: string | null
        }
        Update: {
          attempt_no?: number
          class_id?: string
          created_at?: string
          evidence?: string | null
          id?: string
          lab_id?: string
          status?: string
          student_id?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lab_attempts_lab_id_class_id_fkey"
            columns: ["lab_id", "class_id"]
            isOneToOne: false
            referencedRelation: "lab_assignments"
            referencedColumns: ["id", "class_id"]
          },
          {
            foreignKeyName: "lab_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_results: {
        Row: {
          attempt_id: string
          feedback: string
          outcome: string
          reviewed_at: string
          reviewed_by: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          feedback: string
          outcome: string
          reviewed_at?: string
          reviewed_by: string
        }
        Update: {
          attempt_id?: string
          feedback?: string
          outcome?: string
          reviewed_at?: string
          reviewed_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "lab_results_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "lab_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_results_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_audit_events: {
        Row: {
          actor_id: string
          attempt_id: string | null
          class_id: string
          created_at: string
          event: string
          id: string
          lab_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          attempt_id?: string | null
          class_id: string
          created_at?: string
          event: string
          id?: string
          lab_id: string
        }
        Update: {
          actor_id?: string
          attempt_id?: string | null
          class_id?: string
          created_at?: string
          event?: string
          id?: string
          lab_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lab_audit_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_audit_events_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "lab_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_audit_events_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_audit_events_lab_id_fkey"
            columns: ["lab_id"]
            isOneToOne: false
            referencedRelation: "lab_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      runtime_instances: {
        Row: {
          attempt_id: string
          created_at: string
          expires_at: string
          id: string
          provider_kind: string
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          created_at?: string
          expires_at: string
          id?: string
          provider_kind: string
          state: string
          updated_at?: string
        }
        Update: {
          attempt_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          provider_kind?: string
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "runtime_instances_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "lab_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      runtime_audit_events: {
        Row: {
          created_at: string
          id: string
          instance_id: string
          state: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          instance_id: string
          state: string
        }
        Update: {
          created_at?: string
          id?: string
          instance_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "runtime_audit_events_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "runtime_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_modules: {
        Row: {
          archived_at: string | null
          class_id: string
          created_by: string
          id: string
          instructions: string
          objectives: string
          published: boolean
          revision: number
          sequence_no: number
          title: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          class_id: string
          created_by: string
          id?: string
          instructions?: string
          objectives?: string
          published?: boolean
          revision?: number
          sequence_no: number
          title: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          archived_at?: string | null
          class_id?: string
          created_by?: string
          id?: string
          instructions?: string
          objectives?: string
          published?: boolean
          revision?: number
          sequence_no?: number
          title?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_modules_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_modules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_modules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_resources: {
        Row: {
          created_at: string
          created_by: string
          id: string
          module_id: string
          object_path: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          module_id: string
          object_path?: never
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          module_id?: string
          object_path?: never
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_resources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_resources_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "learning_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      module_completions: {
        Row: {
          class_id: string
          completed: boolean
          marked_by: string
          module_id: string
          revision: number
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          completed: boolean
          marked_by: string
          module_id: string
          revision: number
          student_id: string
          updated_at?: string
        }
        Update: {
          class_id?: string
          completed?: boolean
          marked_by?: string
          module_id?: string
          revision?: number
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "module_completions_class_id_student_id_fkey"
            columns: ["class_id", "student_id"]
            isOneToOne: false
            referencedRelation: "enrolments"
            referencedColumns: ["class_id", "student_id"]
          },
          {
            foreignKeyName: "module_completions_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "module_completions_module_id_class_id_fkey"
            columns: ["module_id", "class_id"]
            isOneToOne: false
            referencedRelation: "learning_modules"
            referencedColumns: ["id", "class_id"]
          },
        ]
      }
      learning_workspace_audit: {
        Row: {
          actor_id: string
          class_id: string
          created_at: string
          event: string
          id: string
          reason: string
          revision: number | null
          student_id: string | null
          target_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          class_id: string
          created_at?: string
          event: string
          id?: string
          reason?: string
          revision?: number | null
          student_id?: string | null
          target_id: string
        }
        Update: {
          actor_id?: string
          class_id?: string
          created_at?: string
          event?: string
          id?: string
          reason?: string
          revision?: number | null
          student_id?: string | null
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_workspace_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_workspace_audit_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_workspace_audit_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      instructor_notes: {
        Row: {
          author_id: string
          class_id: string
          created_at: string
          id: string
          note: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          class_id: string
          created_at?: string
          id?: string
          note: string
          student_id: string
        }
        Update: {
          author_id?: string
          class_id?: string
          created_at?: string
          id?: string
          note?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "instructor_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "instructor_notes_class_id_student_id_fkey"
            columns: ["class_id", "student_id"]
            isOneToOne: false
            referencedRelation: "enrolments"
            referencedColumns: ["class_id", "student_id"]
          },
        ]
      }
      guardian_relationships: {
        Row: {
          created_by: string
          guardian_id: string
          id: string
          revoked_at: string | null
          revoked_by: string | null
          student_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          created_by: string
          guardian_id: string
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          student_id: string
          verified_at?: string
        }
        Update: {
          created_by?: string
          guardian_id?: string
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          student_id?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guardian_relationships_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guardian_relationships_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guardian_relationships_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guardian_relationships_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "learner_admissions"
            referencedColumns: ["student_id"]
          },
        ]
      }
      manual_payment_records: {
        Row: {
          amount_sen: number
          bank_reference: string
          billing_month: string
          id: string
          plan_id: string
          programme_name: string
          received_on: string
          recorded_at: string
          recorded_by: string
          student_id: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_sen: number
          bank_reference: string
          billing_month: string
          id?: string
          plan_id: string
          programme_name: string
          received_on: string
          recorded_at?: string
          recorded_by: string
          student_id: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_sen?: number
          bank_reference?: string
          billing_month?: string
          id?: string
          plan_id?: string
          programme_name?: string
          received_on?: string
          recorded_at?: string
          recorded_by?: string
          student_id?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "manual_payment_records_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_payment_records_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_payment_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "learner_admissions"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "manual_payment_records_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      qa_memberships: {
        Row: {
          activated_at: string
          approved_receipt_id: string
          ends_at: string
          invoice_id: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at: string
          approved_receipt_id: string
          ends_at: string
          invoice_id: string
          starts_at: string
        }
        Update: {
          activated_at?: string
          approved_receipt_id?: string
          ends_at?: string
          invoice_id?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qa_memberships_approved_receipt_id_fkey"
            columns: ["approved_receipt_id"]
            isOneToOne: true
            referencedRelation: "payment_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qa_memberships_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: true
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_settings: {
        Row: {
          id: string
          payee_label: string
          qr_path: string
          mime: string
          created_by: string
          created_at: string
          activated_at: string | null
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      invoices: {
        Row: {
          id: string
          student_id: string
          plan_id: string
          programme_name: string
          billing_month: string
          amount_sen: number
          currency: string
          method: string
          settings_id: string
          status: string
          created_at: string
          created_by: string
          paid_at: string | null
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      payment_receipts: {
        Row: {
          id: string
          invoice_id: string
          object_path: string
          mime: string
          status: string
          created_at: string
          submitted_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          decision_reason: string | null
          bank_reference: string | null
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }

      breaking_barriers_placements: {
        Row: {student_id:string;class_id:string;revision:number;assigned_by:string;assigned_at:string}
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      breaking_barriers_placement_events: {
        Row: {student_id:string;revision:number;old_class_id:string|null;new_class_id:string;actor_id:string;changed_at:string}
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }

      attendance: {
        Row: { id:string; session_id:string; class_id:string; student_id:string; status:string; revision:number; marked_by:string; updated_at:string }
        Insert: { id?:string;session_id:string;class_id:string;student_id:string;status:string;revision:number;marked_by:string;updated_at?:string }
        Update: Partial<Database["public"]["Tables"]["attendance"]["Row"]>
        ComputedFields: never
        Relationships: []
      }
      attendance_audit: {
        Row: { id:string; attendance_id:string; class_id:string; actor_id:string; old_status:string|null; new_status:string; revision:number; reason:string; changed_at:string }
        Insert: { id?:string;attendance_id:string;class_id:string;actor_id:string;old_status?:string|null;new_status:string;revision:number;reason:string;changed_at?:string }
        Update: Partial<Database["public"]["Tables"]["attendance_audit"]["Row"]>
        ComputedFields: never
        Relationships: []
      }
      progress_records: {
        Row: { id:string; class_id:string; student_id:string; revision:number; progress_percent:number; feedback:string; recorded_by:string; recorded_at:string }
        Insert: { id?:string;class_id:string;student_id:string;revision:number;progress_percent:number;feedback:string;recorded_by:string;recorded_at?:string }
        Update: Partial<Database["public"]["Tables"]["progress_records"]["Row"]>
        ComputedFields: never
        Relationships: []
      }

      // Batch 8B provisional types, regenerate on real isolated Supabase later.
      learning_invitations: {
        Row: { id: string; email: string; invited_role: string; created_by: string; created_at: string; expires_at: string; claimed_at: string | null; claimed_by: string | null; revoked_at: string | null; revoked_by: string | null }
        Insert: { email: string; invited_role: string; id?: string; created_by?: string; created_at?: string; expires_at?: string; claimed_at?: string | null; claimed_by?: string | null; revoked_at?: string | null; revoked_by?: string | null }
        Update: Partial<Database["public"]["Tables"]["learning_invitations"]["Row"]>
        ComputedFields: never
        Relationships: []
      }
      learner_admissions: {
        Row: { student_id: string; invitation_id: string; admitted_at: string }
        Insert: { student_id: string; invitation_id: string; admitted_at?: string }
        Update: { student_id?: string; invitation_id?: string; admitted_at?: string }
        ComputedFields: never
        Relationships: [
          { foreignKeyName: "learner_admissions_student_id_fkey"; columns: ["student_id"]; isOneToOne: true; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "learner_admissions_invitation_id_fkey"; columns: ["invitation_id"]; isOneToOne: true; referencedRelation: "learning_invitations"; referencedColumns: ["id"] }
        ]
      }
      enrolments: {
        Row: { id: string; class_id: string; student_id: string; seat_no: number; created_by: string; created_at: string }
        Insert: { id?: string; class_id: string; student_id: string; seat_no?: number; created_by?: string; created_at?: string }
        Update: Partial<Database["public"]["Tables"]["enrolments"]["Row"]>
        ComputedFields: never
        Relationships: [
          { foreignKeyName: "enrolments_class_id_fkey"; columns: ["class_id"]; isOneToOne: false; referencedRelation: "classes"; referencedColumns: ["id"] },
          { foreignKeyName: "enrolments_student_id_fkey"; columns: ["student_id"]; isOneToOne: false; referencedRelation: "learner_admissions"; referencedColumns: ["student_id"] }
        ]
      }

      // Provisional local schema types; regenerate from the isolated real stack before release.
      class_schedule_audit: {
        Row: {id:string;class_id:string;session_id:string|null;actor_id:string;action:string;reason:string;before_state:Json;after_state:Json;changed_at:string}
        Insert: Record<string,never>
        Update: Record<string,never>
        Relationships: []
      }
      classes: {
        Row: { revision:number; id: string; programme_slug: string; title: string; instructor_id: string | null; trainer_assistant_id: string | null; capacity: number | null; cohort_code: string | null; preferred_window: string | null; assigned_by: string | null; assigned_at: string | null; manual_enrolment_allowed: boolean; created_by: string; created_at: string }
        Insert: { id?: string; programme_slug: string; title: string; instructor_id?: string | null; trainer_assistant_id?: string | null; capacity?: number | null; cohort_code?: string | null; preferred_window?: string | null; assigned_by?: string | null; assigned_at?: string | null; manual_enrolment_allowed?: boolean; created_by?: string; created_at?: string }
        Update: { id?: string; programme_slug?: string; title?: string; instructor_id?: string; trainer_assistant_id?: string | null; capacity?: number; manual_enrolment_allowed?: boolean; created_by?: string; created_at?: string }
        ComputedFields: never
        Relationships: [
          { foreignKeyName: "classes_programme_slug_fkey"; columns: ["programme_slug"]; isOneToOne: false; referencedRelation: "programmes"; referencedColumns: ["slug"] },
          { foreignKeyName: "classes_instructor_id_fkey"; columns: ["instructor_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "classes_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }
        ]
      }
      sessions: {
        Row: { lesson_instructor_id:string|null; lesson_assistant_id:string|null; revision:number; cancelled_at:string|null; cancelled_by:string|null; id: string; class_id: string; title: string; starts_at: string; ends_at: string; created_by: string; created_at: string }
        Insert: { lesson_instructor_id?:string|null; lesson_assistant_id?:string|null; id?: string; class_id: string; title: string; starts_at: string; ends_at: string; created_by?: string; created_at?: string }
        Update: { lesson_instructor_id?:string|null; lesson_assistant_id?:string|null; id?: string; class_id?: string; title?: string; starts_at?: string; ends_at?: string; created_by?: string; created_at?: string }
        ComputedFields: never
        Relationships: [
          { foreignKeyName: "sessions_lesson_instructor_id_fkey"; columns: ["lesson_instructor_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "sessions_lesson_assistant_id_fkey"; columns: ["lesson_assistant_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "sessions_class_id_fkey"; columns: ["class_id"]; isOneToOne: false; referencedRelation: "classes"; referencedColumns: ["id"] },
          { foreignKeyName: "sessions_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] }
        ]
      }

            catalogue_price_audit: {
        Row: {
          id: string
          actor_id: string
          plan_id: string
          old_price_sen: number
          new_price_sen: number
          changed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          actor_id: string
          plan_id: string
          old_price_sen: number
          new_price_sen: number
          changed_at?: string
        }
        Update: {
          id?: string
          actor_id?: string
          plan_id?: string
          old_price_sen?: number
          new_price_sen?: number
          changed_at?: string
        }
        Relationships: []
      }
      membership_plans: {
        Row: {
          active: boolean
          id: string
          kind: string
          price_sen: number
          programme_slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id?: string
          kind: string
          price_sen: number
          programme_slug: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          id?: string
          kind?: string
          price_sen?: number
          programme_slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_plans_programme_slug_fkey"
            columns: ["programme_slug"]
            isOneToOne: false
            referencedRelation: "programmes"
            referencedColumns: ["slug"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: string
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          account_status?: string
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      programmes: {
        Row: {
          active: boolean
          name: string
          slug: string
          audience: string
          application_closes_on: string | null
          planned_start_on: string | null
          created_by: string | null
          created_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          name: string
          slug: string
          audience: string
          application_closes_on?: string | null
          planned_start_on?: string | null
          created_by?: string | null
          created_at?: string | null
        }
        Update: {
          active?: boolean
          name?: string
          slug?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          assigned_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          role: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      qa_membership_status: {
        Row: {
          activated_at: string | null
          ends_at: string | null
          invoice_id: string | null
          starts_at: string | null
          state: string | null
          student_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "invoices_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "learner_admissions"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "qa_memberships_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: true
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      latest_learning_progress: { Row: Database["public"]["Tables"]["progress_records"]["Row"]; Relationships: [] }
    }
    Functions: {
      publish_leadership: {Args:Record<PropertyKey, never>;Returns:undefined}
      unpublish_leadership: {Args:Record<PropertyKey, never>;Returns:undefined}
 payroll_month: { Args: { p_month: string }; Returns: { session_id: string; duty: string; staff_id: string; staff_name: string; class_title: string; lesson_title: string; starts_at: string; ends_at: string; amount_sen: number; status: string; paid_at: string | null; payment_reference: string | null }[] }; record_payroll_payment: { Args: { p_session: string; p_duty: string; p_staff: string; p_reference: string }; Returns: boolean };
      public_special_programme_catalogue: {Args:Record<PropertyKey, never>;Returns:{slug:string;name:string;price_sen:number;application_closes_on:string|null;planned_start_on:string|null}[]}
      public_class_schedule: {Args:{p_start:string;p_end:string};Returns:{id:string;title:string;programme:string;starts_at:string;ends_at:string;seats_remaining:number|null}[]}
      publish_class_session: {Args:{p_session:string;p_title:string;p_publish:boolean};Returns:boolean}

      stripe_checkout_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      stripe_recurring_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      stripe_checkout_quote: { Args: Record<PropertyKey, never>; Returns: number | null }

      production_workspace_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      inbox_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      mark_notice: { Args: { p_id: string }; Returns: boolean }
      set_notice_preferences: {
        Args: { p_reminders: boolean }
        Returns: boolean
      }
      sweep_notices: { Args: Record<PropertyKey, never>; Returns: number }
      report_rows: {
        Args: {
          p_class: string | null
          p_end: string
          p_group: string
          p_instructor: string | null
          p_programme: string | null
          p_start: string
        }
        Returns: Json
      }
      events_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      save_event: {
        Args: {
          p_capacity: number
          p_class: string
          p_close: string
          p_description: string
          p_end: string
          p_id: string | null
          p_kind: string
          p_participation: string
          p_start: string
          p_team_limit: number
          p_title: string
        }
        Returns: string
      }
      event_transition: {
        Args: { p_event: string; p_state: string }
        Returns: boolean
      }
      create_challenge: {
        Args: {
          p_category: string
          p_description: string
          p_event: string
          p_flag: string
          p_hint: string
          p_penalty: number
          p_points: number
          p_title: string
        }
        Returns: string
      }
      register_event: {
        Args: { p_alias: string; p_event: string; p_join: string | null }
        Returns: string
      }
      unlock_ctf_hint: { Args: { p_challenge: string }; Returns: string }
      submit_ctf_flag: {
        Args: { p_challenge: string; p_flag: string; p_request: string }
        Returns: string
      }
      ctf_scoreboard: {
        Args: { p_event: string }
        Returns: {
          alias: string
          last_solve: string
          score: number
          solves: number
        }[]
      }
      my_ctf_progress: {
        Args: { p_event: string }
        Returns: {
          attempts: number
          challenge_id: string
          hint_text: string
          hint_unlocked: boolean
          points_awarded: number
          solved: boolean
        }[]
      }
      assessments_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      create_assessment: {
        Args: {
          p_answer: string
          p_class: string
          p_instructions: string
          p_mandatory: boolean
          p_max: number
          p_mode: string
          p_pass: number
          p_title: string
        }
        Returns: string
      }
      publish_assessment: { Args: { p_id: string }; Returns: boolean }
      submit_assessment: {
        Args: {
          p_answer: string
          p_assessment: string
          p_evidence: string
          p_id: string
        }
        Returns: string
      }
      review_assessment: {
        Args: { p_feedback: string; p_score: number; p_submission: string }
        Returns: boolean
      }
      set_certificate_rule: {
        Args: { p_attendance: number; p_class: string; p_progress: number }
        Returns: boolean
      }
      certificate_eligibility: {
        Args: { p_class: string; p_student: string }
        Returns: {
          attendance: number
          eligible: boolean
          passed_count: number
          progress: number
          required_attendance: number
          required_count: number
          required_progress: number
        }[]
      }
      issue_certificate: {
        Args: { p_class: string; p_student: string }
        Returns: string
      }
      revoke_certificate: {
        Args: { p_id: string; p_reason: string }
        Returns: boolean
      }
      my_learning_rank: { Args: Record<PropertyKey, never>; Returns: string }
      verify_certificate: { Args: { p_code: string }; Returns: string }
      save_lab: {
        Args: {
          p_archive: boolean
          p_class: string
          p_due: string | null
          p_expected: number
          p_id: string | null
          p_instructions: string
          p_kind: string
          p_max: number
          p_publish: boolean
          p_title: string
        }
        Returns: string
      }
      start_lab: { Args: { p_lab: string }; Returns: string }
      submit_lab: {
        Args: { p_abandon: boolean; p_attempt: string; p_evidence: string }
        Returns: boolean
      }
      review_lab: {
        Args: { p_attempt: string; p_feedback: string; p_outcome: string }
        Returns: boolean
      }
      lab_workspace_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      own_learning_classes: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          title: string
        }[]
      }
      save_learning_module: {
        Args: {
          p_archive: boolean
          p_class: string
          p_expected: number
          p_id: string | null
          p_instructions: string
          p_objectives: string
          p_publish: boolean
          p_sequence: number
          p_title: string
        }
        Returns: string
      }
      reserve_learning_resource: {
        Args: { p_module: string; p_title: string }
        Returns: string
      }
      finish_learning_resource: {
        Args: { p_archive: boolean; p_id: string }
        Returns: boolean
      }
      mark_module_completion: {
        Args: {
          p_completed: boolean
          p_expected: number
          p_module: string
          p_reason: string
          p_student: string
        }
        Returns: boolean
      }
      add_instructor_note: {
        Args: { p_class: string; p_note: string; p_student: string }
        Returns: boolean
      }
      link_guardian: {
        Args: { p_guardian: string; p_student: string; p_verified: boolean }
        Returns: string
      }
      link_guardian_email: {
        Args: {
          p_guardian_email: string
          p_student_email: string
          p_verified: boolean
        }
        Returns: string
      }
      revoke_guardian_link: { Args: { p_id: string }; Returns: boolean }
      guardian_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          class_id: string | null
          class_title: string | null
          completed_modules: number
          display_name: string | null
          marked_count: number
          present_count: number
          progress_percent: number | null
          student_id: string
        }[]
      }
      manual_reconciliation_open: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      record_manual_payment: {
        Args: {
          p_amount_sen: number
          p_month: string
          p_received: string
          p_reference: string
          p_student: string
        }
        Returns: string
      }
      void_manual_payment: {
        Args: { p_id: string; p_reason: string }
        Returns: boolean
      }
      manual_payment_history: {
        Args: { p_offset: number; p_own: boolean }
        Returns: {
          amount_sen: number
          bank_reference: string | null
          billing_month: string
          id: string
          programme_name: string
          received_on: string
          recorded_at: string
          state: string
          student_id: string
        }[]
      }

      create_class_and_session: {Args:{p_title:string;p_programme:string;p_instructor:string;p_assistant:string|null;p_capacity:number;p_manual:boolean;p_session_title:string;p_start:string;p_end:string};Returns:string}
      set_class_assistant: {Args:{p_class:string;p_expected:number;p_assistant:string|null;p_reason:string};Returns:boolean}
      edit_class: {Args:{p_class:string;p_expected:number;p_title:string;p_window:string|null;p_tutor:string|null;p_capacity:number|null;p_reason:string};Returns:boolean}
      edit_session: {Args:{p_session:string;p_expected:number;p_title:string|null;p_start:string|null;p_end:string|null;p_cancel:boolean;p_reason:string};Returns:boolean}
      qa_prepare_qr: {Args:{p_payee:string;p_mime:string};Returns:string}
      qa_activate_qr: {Args:{p_id:string};Returns:boolean}
      qa_issue_invoice: {Args:{p_student:string;p_month:string};Returns:string}
      qa_reserve_receipt: {Args:{p_invoice:string;p_mime:string};Returns:string}
      qa_submit_receipt: {Args:{p_receipt:string};Returns:boolean}
      qa_review_receipt: {Args:{p_receipt:string;p_approve:boolean;p_amount_sen:number;p_reference:string;p_reason:string};Returns:boolean}

      assign_breaking_barriers_placement: {Args:{p_student:string;p_class:string;p_expected_revision:number};Returns:boolean}
      my_breaking_barriers_placement: {Args:Record<PropertyKey, never>;Returns:{cohort_code:string;class_title:string;preferred_window:string}[]}

      assign_cohort_tutor: { Args: {p_class:string;p_tutor:string;p_capacity:number}; Returns:boolean }
      create_programme_draft: { Args: { p_slug:string; p_name:string; p_price_sen:number; p_closes:string|null; p_start:string|null }; Returns:boolean }
      learning_roster: { Args:{p_class:string};Returns:{student_id:string;display_name:string|null;enrolled_at:string}[] }
      record_attendance: { Args:{p_session:string;p_student:string;p_status:string;p_expected:number;p_reason:string};Returns:string }
      record_learning_progress: { Args:{p_class:string;p_student:string;p_percent:number;p_feedback:string;p_expected:number};Returns:string }

      claim_learning_invitation: { Args: { p_role: string }; Returns: boolean }
      revoke_learning_invitation: { Args: { p_id: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type Tables<
  Name extends keyof Database["public"]["Tables"]
> = Database["public"]["Tables"][Name]["Row"]

export type TablesInsert<
  Name extends keyof Database["public"]["Tables"]
> = Database["public"]["Tables"][Name]["Insert"]

export type TablesUpdate<
  Name extends keyof Database["public"]["Tables"]
> = Database["public"]["Tables"][Name]["Update"]

export const Constants = {
  public: {
    Enums: {},
  },
} as const


