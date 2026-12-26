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
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          name: string
          slug: string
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
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
