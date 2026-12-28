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
      account_verifications: {
        Row: {
          last_verified_at: string | null
          next_due_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_verified_at?: string | null
          next_due_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          last_verified_at?: string | null
          next_due_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_events: {
        Row: {
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string | null
          event_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string | null
          event_type: string
          id?: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string | null
          event_type?: string
          id?: string
        }
        Relationships: []
      }
      billing_settings: {
        Row: {
          base_currency: string
          id: boolean
          payment_mode: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_currency?: string
          id?: boolean
          payment_mode?: string
          updated_at?: string
        }
        Update: {
          base_currency?: string
          id?: boolean
          payment_mode?: string
          updated_at?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          byte_size: number | null
          category: string | null
          created_at: string
          expires_on: string | null
          file_name: string
          id: string
          life_item_id: string | null
          mime_type: string | null
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          byte_size?: number | null
          category?: string | null
          created_at?: string
          expires_on?: string | null
          file_name: string
          id?: string
          life_item_id?: string | null
          mime_type?: string | null
          storage_path: string
          user_id: string
        }
        Update: {
          byte_size?: number | null
          category?: string | null
          created_at?: string
          expires_on?: string | null
          file_name?: string
          id?: string
          life_item_id?: string | null
          mime_type?: string | null
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_life_item_id_fkey"
            columns: ["life_item_id"]
            isOneToOne: false
            referencedRelation: "life_items"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_proposals: {
        Row: {
          build_brief: string
          created_at: string
          effort: string
          id: string
          owner_id: string
          status: string
          summary: string
          title: string
          updated_at: string
          user_value: string
        }
        ComputedFields: never
        Insert: {
          build_brief: string
          created_at?: string
          effort: string
          id?: string
          owner_id: string
          status?: string
          summary: string
          title: string
          updated_at?: string
          user_value: string
        }
        Update: {
          build_brief?: string
          created_at?: string
          effort?: string
          id?: string
          owner_id?: string
          status?: string
          summary?: string
          title?: string
          updated_at?: string
          user_value?: string
        }
        Relationships: []
      }
      fx_rates: {
        Row: {
          base_currency: string
          currency: string
          fetched_at: string
          rate: number
        }
        ComputedFields: never
        Insert: {
          base_currency: string
          currency: string
          fetched_at?: string
          rate: number
        }
        Update: {
          base_currency?: string
          currency?: string
          fetched_at?: string
          rate?: number
        }
        Relationships: []
      }
      household_members: {
        Row: {
          household_id: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          household_id: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          household_id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
        }
        Relationships: []
      }
      integration_connections: {
        Row: {
          connected_at: string | null
          created_at: string
          external_account_label: string | null
          id: string
          provider: string
          scopes: string[] | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected_at?: string | null
          created_at?: string
          external_account_label?: string | null
          id?: string
          provider: string
          scopes?: string[] | null
          status?: string
          user_id: string
        }
        Update: {
          connected_at?: string | null
          created_at?: string
          external_account_label?: string | null
          id?: string
          provider?: string
          scopes?: string[] | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      life_item_completions: {
        Row: {
          completed_at: string
          id: string
          life_item_id: string | null
          user_id: string
        }
        Insert: {
          completed_at?: string
          id?: string
          life_item_id?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string
          id?: string
          life_item_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "life_item_completions_life_item_id_fkey"
            columns: ["life_item_id"]
            isOneToOne: false
            referencedRelation: "life_items"
            referencedColumns: ["id"]
          },
        ]
      }
      life_items: {
        Row: {
          amount: number | null
          created_at: string
          currency: string | null
          due_date: string | null
          id: string
          kind: string
          metadata: NonNullable<Json>
          notes: string | null
          priority: string | null
          recurrence: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          currency?: string | null
          due_date?: string | null
          id?: string
          kind: string
          metadata?: NonNullable<Json>
          notes?: string | null
          priority?: string | null
          recurrence?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          currency?: string | null
          due_date?: string | null
          id?: string
          kind?: string
          metadata?: NonNullable<Json>
          notes?: string | null
          priority?: string | null
          recurrence?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      owner_invites: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_subunits: number
          billing_interval: string
          channel: string | null
          checkout_url: string | null
          created_at: string
          currency: string
          display_amount_subunits: number | null
          display_currency: string | null
          fees_subunits: number | null
          id: string
          kind: string
          mode: string | null
          paid_at: string | null
          plan: string
          provider: string
          provider_transaction_id: string | null
          reference: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_subunits: number
          billing_interval: string
          channel?: string | null
          checkout_url?: string | null
          created_at?: string
          currency: string
          display_amount_subunits?: number | null
          display_currency?: string | null
          fees_subunits?: number | null
          id?: string
          kind?: string
          mode?: string | null
          paid_at?: string | null
          plan: string
          provider?: string
          provider_transaction_id?: string | null
          reference: string
          status?: string
          user_id?: string | null
        }
        Update: {
          amount_subunits?: number
          billing_interval?: string
          channel?: string | null
          checkout_url?: string | null
          created_at?: string
          currency?: string
          display_amount_subunits?: number | null
          display_currency?: string | null
          fees_subunits?: number | null
          id?: string
          kind?: string
          mode?: string | null
          paid_at?: string | null
          plan?: string
          provider?: string
          provider_transaction_id?: string | null
          reference?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_plan_fkey"
            columns: ["plan"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["plan"]
          },
        ]
      }
      plan_prices: {
        Row: {
          active: boolean
          amount_subunits: number
          billing_interval: string
          converted_at: string | null
          created_at: string
          currency: string
          fx_rate: number | null
          id: string
          plan: string
          provider: string
          provider_plan_code: string | null
          provider_plan_code_live: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_subunits: number
          billing_interval: string
          converted_at?: string | null
          created_at?: string
          currency: string
          fx_rate?: number | null
          id?: string
          plan: string
          provider?: string
          provider_plan_code?: string | null
          provider_plan_code_live?: string | null
          source?: string
        }
        Update: {
          active?: boolean
          amount_subunits?: number
          billing_interval?: string
          converted_at?: string | null
          created_at?: string
          currency?: string
          fx_rate?: number | null
          id?: string
          plan?: string
          provider?: string
          provider_plan_code?: string | null
          provider_plan_code_live?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_prices_plan_fkey"
            columns: ["plan"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["plan"]
          },
        ]
      }
      plans: {
        Row: {
          name: string
          plan: string
          record_limit: number | null
          sort_order: number
          tagline: string
        }
        ComputedFields: never
        Insert: {
          name: string
          plan: string
          record_limit?: number | null
          sort_order?: number
          tagline?: string
        }
        Update: {
          name?: string
          plan?: string
          record_limit?: number | null
          sort_order?: number
          tagline?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          country: string | null
          created_at: string
          currency: string | null
          date_format: string | null
          id: string
          language: string | null
          living_arrangement: string | null
          onboarding_completed: boolean
          preferred_name: string | null
          priorities: string[] | null
          region: string | null
          timezone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          currency?: string | null
          date_format?: string | null
          id: string
          language?: string | null
          living_arrangement?: string | null
          onboarding_completed?: boolean
          preferred_name?: string | null
          priorities?: string[] | null
          region?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          country?: string | null
          created_at?: string
          currency?: string | null
          date_format?: string | null
          id?: string
          language?: string | null
          living_arrangement?: string | null
          onboarding_completed?: boolean
          preferred_name?: string | null
          priorities?: string[] | null
          region?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      provider_currencies: {
        Row: {
          checked_at: string
          currency: string
          provider: string
          status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          currency: string
          provider: string
          status?: string
        }
        Update: {
          checked_at?: string
          currency?: string
          provider?: string
          status?: string
        }
        Relationships: []
      }
      reminders: {
        Row: {
          channel: string
          created_at: string
          id: string
          life_item_id: string | null
          remind_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          id?: string
          life_item_id?: string | null
          remind_at: string
          status?: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          id?: string
          life_item_id?: string | null
          remind_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_life_item_id_fkey"
            columns: ["life_item_id"]
            isOneToOne: false
            referencedRelation: "life_items"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_entitlements: {
        Row: {
          amount_subunits: number | null
          billing_interval: string | null
          cancelled_at: string | null
          currency: string | null
          current_period_end: string | null
          mode: string
          plan: string
          provider: string | null
          provider_customer_id: string | null
          provider_subscription_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_subunits?: number | null
          billing_interval?: string | null
          cancelled_at?: string | null
          currency?: string | null
          current_period_end?: string | null
          mode?: string
          plan?: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_subunits?: number | null
          billing_interval?: string | null
          cancelled_at?: string | null
          currency?: string | null
          current_period_end?: string | null
          mode?: string
          plan?: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      verification_attempts: {
        Row: {
          created_at: string
          id: string
          reason: string | null
          succeeded: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason?: string | null
          succeeded: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string | null
          succeeded?: boolean
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      effective_plan: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      my_verification_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      owner_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      owner_verification_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      record_verification: {
        Args: { _reason: string; _succeeded: boolean; _user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
