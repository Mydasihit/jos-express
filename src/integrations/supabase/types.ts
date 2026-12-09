export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      booking_passengers: {
        Row: {
          booking_id: string;
          checked_in: boolean;
          full_name: string;
          id: string;
          phone: string | null;
          seat_no: number;
        };
        ComputedFields: never;
        Insert: {
          booking_id: string;
          checked_in?: boolean;
          full_name: string;
          id?: string;
          phone?: string | null;
          seat_no: number;
        };
        Update: {
          booking_id?: string;
          checked_in?: boolean;
          full_name?: string;
          id?: string;
          phone?: string | null;
          seat_no?: number;
        };
        Relationships: [
          {
            foreignKeyName: "booking_passengers_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
        ];
      };
      bookings: {
        Row: {
          admin_note: string | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          channel: Database["public"]["Enums"]["booking_channel"];
          contact_email: string | null;
          contact_name: string | null;
          contact_phone: string | null;
          created_at: string;
          id: string;
          paid_at: string | null;
          passenger_user_id: string | null;
          payment_fee: number | null;
          payment_method: string | null;
          payment_ref: string | null;
          reference: string;
          refund_due: boolean;
          seats: number[];
          source: string | null;
          status: Database["public"]["Enums"]["booking_status"];
          total: number;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          admin_note?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          channel?: Database["public"]["Enums"]["booking_channel"];
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          paid_at?: string | null;
          passenger_user_id?: string | null;
          payment_fee?: number | null;
          payment_method?: string | null;
          payment_ref?: string | null;
          reference: string;
          refund_due?: boolean;
          seats: number[];
          source?: string | null;
          status?: Database["public"]["Enums"]["booking_status"];
          total: number;
          trip_id: string;
        };
        Update: {
          admin_note?: string | null;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          channel?: Database["public"]["Enums"]["booking_channel"];
          contact_email?: string | null;
          contact_name?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          id?: string;
          paid_at?: string | null;
          passenger_user_id?: string | null;
          payment_fee?: number | null;
          payment_method?: string | null;
          payment_ref?: string | null;
          reference?: string;
          refund_due?: boolean;
          seats?: number[];
          source?: string | null;
          status?: Database["public"]["Enums"]["booking_status"];
          total?: number;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bookings_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      drivers: {
        Row: {
          created_at: string;
          id: string;
          license_no: string | null;
          onboarding_paid: boolean;
          park_id: string | null;
          rating: number | null;
          trips_count: number | null;
          user_id: string;
          verification: Database["public"]["Enums"]["verification_status"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          license_no?: string | null;
          onboarding_paid?: boolean;
          park_id?: string | null;
          rating?: number | null;
          trips_count?: number | null;
          user_id: string;
          verification?: Database["public"]["Enums"]["verification_status"];
        };
        Update: {
          created_at?: string;
          id?: string;
          license_no?: string | null;
          onboarding_paid?: boolean;
          park_id?: string | null;
          rating?: number | null;
          trips_count?: number | null;
          user_id?: string;
          verification?: Database["public"]["Enums"]["verification_status"];
        };
        Relationships: [
          {
            foreignKeyName: "drivers_park_id_fkey";
            columns: ["park_id"];
            isOneToOne: false;
            referencedRelation: "parks";
            referencedColumns: ["id"];
          },
        ];
      };
      park_staff: {
        Row: {
          created_at: string;
          id: string;
          park_id: string;
          staff_role: string;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          park_id: string;
          staff_role?: string;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          park_id?: string;
          staff_role?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "park_staff_park_id_fkey";
            columns: ["park_id"];
            isOneToOne: false;
            referencedRelation: "parks";
            referencedColumns: ["id"];
          },
        ];
      };
      email_log: {
        Row: {
          booking_id: string;
          created_at: string;
          email: string;
          id: string;
          kind: string;
        };
        Insert: {
          booking_id: string;
          created_at?: string;
          email: string;
          id?: string;
          kind: string;
        };
        Update: {
          booking_id?: string;
          created_at?: string;
          email?: string;
          id?: string;
          kind?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_log_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
        ];
      };
      email_optouts: {
        Row: {
          created_at: string;
          email: string;
        };
        Insert: {
          created_at?: string;
          email: string;
        };
        Update: {
          created_at?: string;
          email?: string;
        };
        Relationships: [];
      };
      faqs: {
        Row: {
          active: boolean;
          answer: string;
          created_at: string;
          id: string;
          question: string;
          route_id: string | null;
          scope: string;
          sort: number;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          answer: string;
          created_at?: string;
          id?: string;
          question: string;
          route_id?: string | null;
          scope: string;
          sort?: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          answer?: string;
          created_at?: string;
          id?: string;
          question?: string;
          route_id?: string | null;
          scope?: string;
          sort?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      market_fares: {
        Row: {
          booking_method: string | null;
          checked_at: string;
          created_at: string;
          departure_times: string | null;
          id: string;
          operator_name: string;
          pickup_point: string | null;
          price: number;
          price_max: number | null;
          route_id: string;
          seats: number | null;
          sort: number;
          source_url: string | null;
          updated_at: string;
          vehicle: string;
        };
        Insert: {
          booking_method?: string | null;
          checked_at?: string;
          created_at?: string;
          departure_times?: string | null;
          id?: string;
          operator_name: string;
          pickup_point?: string | null;
          price: number;
          price_max?: number | null;
          route_id: string;
          seats?: number | null;
          sort?: number;
          source_url?: string | null;
          updated_at?: string;
          vehicle: string;
        };
        Update: {
          booking_method?: string | null;
          checked_at?: string;
          created_at?: string;
          departure_times?: string | null;
          id?: string;
          operator_name?: string;
          pickup_point?: string | null;
          price?: number;
          price_max?: number | null;
          route_id?: string;
          seats?: number | null;
          sort?: number;
          source_url?: string | null;
          updated_at?: string;
          vehicle?: string;
        };
        Relationships: [];
      };
      site_settings: {
        Row: {
          address: string | null;
          dropoff_points: Json;
          email: string | null;
          google_review_url: string | null;
          id: number;
          legal_name: string;
          phone_display: string;
          same_as: string[];
          updated_at: string;
          whatsapp: string;
        };
        Insert: {
          address?: string | null;
          dropoff_points?: Json;
          email?: string | null;
          google_review_url?: string | null;
          id?: number;
          legal_name?: string;
          phone_display?: string;
          same_as?: string[];
          updated_at?: string;
          whatsapp?: string;
        };
        Update: {
          address?: string | null;
          dropoff_points?: Json;
          email?: string | null;
          google_review_url?: string | null;
          id?: number;
          legal_name?: string;
          phone_display?: string;
          same_as?: string[];
          updated_at?: string;
          whatsapp?: string;
        };
        Relationships: [];
      };
      testimonials: {
        Row: {
          booking_id: string | null;
          consent_given_at: string;
          consent_note: string;
          created_at: string;
          first_name: string;
          id: string;
          published: boolean;
          quote: string;
          route_id: string | null;
          travel_month: string;
          updated_at: string;
        };
        Insert: {
          booking_id?: string | null;
          consent_given_at: string;
          consent_note: string;
          created_at?: string;
          first_name: string;
          id?: string;
          published?: boolean;
          quote: string;
          route_id?: string | null;
          travel_month: string;
          updated_at?: string;
        };
        Update: {
          booking_id?: string | null;
          consent_given_at?: string;
          consent_note?: string;
          created_at?: string;
          first_name?: string;
          id?: string;
          published?: boolean;
          quote?: string;
          route_id?: string | null;
          travel_month?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      parks: {
        Row: {
          directions: string | null;
          lat: number | null;
          lng: number | null;
          opening_hours: string | null;
          photos: string[];
          seo_updated_at: string;
          slug: string | null;
          what_to_bring: string | null;
          address: string;
          created_at: string;
          id: string;
          manager_name: string | null;
          name: string;
          phone: string | null;
          status: Database["public"]["Enums"]["park_status"];
        };
        ComputedFields: never;
        Insert: {
          directions?: string | null;
          lat?: number | null;
          lng?: number | null;
          opening_hours?: string | null;
          photos?: string[];
          seo_updated_at?: string;
          slug?: string | null;
          what_to_bring?: string | null;
          address: string;
          created_at?: string;
          id?: string;
          manager_name?: string | null;
          name: string;
          phone?: string | null;
          status?: Database["public"]["Enums"]["park_status"];
        };
        Update: {
          directions?: string | null;
          lat?: number | null;
          lng?: number | null;
          opening_hours?: string | null;
          photos?: string[];
          seo_updated_at?: string;
          slug?: string | null;
          what_to_bring?: string | null;
          address?: string;
          created_at?: string;
          id?: string;
          manager_name?: string | null;
          name?: string;
          phone?: string | null;
          status?: Database["public"]["Enums"]["park_status"];
        };
        Relationships: [];
      };
      payment_events: {
        Row: {
          amount_kobo: number | null;
          booking_reference: string | null;
          id: string;
          outcome: string;
          payload: Json | null;
          provider: string;
          received_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_kobo?: number | null;
          booking_reference?: string | null;
          id: string;
          outcome: string;
          payload?: Json | null;
          provider: string;
          received_at?: string;
        };
        Update: {
          amount_kobo?: number | null;
          booking_reference?: string | null;
          id?: string;
          outcome?: string;
          payload?: Json | null;
          provider?: string;
          received_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
          phone: string | null;
          welcomed_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id: string;
          phone?: string | null;
          welcomed_at?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          phone?: string | null;
          welcomed_at?: string | null;
        };
        Relationships: [];
      };
      pwa_install_events: {
        Row: {
          created_at: string;
          event: string;
          id: string;
          platform: string | null;
          user_agent: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event: string;
          id?: string;
          platform?: string | null;
          user_agent?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          event?: string;
          id?: string;
          platform?: string | null;
          user_agent?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      routes: {
        Row: {
          active: boolean;
          base_fare: number;
          created_at: string;
          destination: string;
          distance_km: number | null;
          duration_hrs: number | null;
          id: string;
          origin: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          base_fare: number;
          created_at?: string;
          destination: string;
          distance_km?: number | null;
          duration_hrs?: number | null;
          id?: string;
          origin: string;
        };
        Update: {
          active?: boolean;
          base_fare?: number;
          created_at?: string;
          destination?: string;
          distance_km?: number | null;
          duration_hrs?: number | null;
          id?: string;
          origin?: string;
        };
        Relationships: [];
      };
      trips: {
        Row: {
          arrive_at: string | null;
          booking_cutoff_at: string | null;
          booking_fee: number;
          capacity: number;
          created_at: string;
          depart_at: string;
          driver_user_id: string | null;
          dropoff_point: string | null;
          fare: number;
          guarantee_cost: number;
          guaranteed: boolean;
          id: string;
          park_id: string | null;
          reminder_sent_at: string | null;
          route_id: string;
          seats_taken: number;
          status: Database["public"]["Enums"]["trip_status"];
          vehicle_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          arrive_at?: string | null;
          booking_cutoff_at?: string | null;
          booking_fee?: number;
          capacity?: number;
          created_at?: string;
          depart_at: string;
          driver_user_id?: string | null;
          dropoff_point?: string | null;
          fare: number;
          guarantee_cost?: number;
          guaranteed?: boolean;
          id?: string;
          park_id?: string | null;
          reminder_sent_at?: string | null;
          route_id: string;
          seats_taken?: number;
          status?: Database["public"]["Enums"]["trip_status"];
          vehicle_id?: string | null;
        };
        Update: {
          arrive_at?: string | null;
          booking_cutoff_at?: string | null;
          booking_fee?: number;
          capacity?: number;
          created_at?: string;
          depart_at?: string;
          driver_user_id?: string | null;
          dropoff_point?: string | null;
          fare?: number;
          guarantee_cost?: number;
          guaranteed?: boolean;
          id?: string;
          park_id?: string | null;
          reminder_sent_at?: string | null;
          route_id?: string;
          seats_taken?: number;
          status?: Database["public"]["Enums"]["trip_status"];
          vehicle_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "trips_park_id_fkey";
            columns: ["park_id"];
            isOneToOne: false;
            referencedRelation: "parks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trips_route_id_fkey";
            columns: ["route_id"];
            isOneToOne: false;
            referencedRelation: "routes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trips_vehicle_id_fkey";
            columns: ["vehicle_id"];
            isOneToOne: false;
            referencedRelation: "vehicles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      vehicles: {
        Row: {
          capacity: number;
          created_at: string;
          driver_user_id: string | null;
          id: string;
          park_id: string | null;
          plate: string;
          status: Database["public"]["Enums"]["vehicle_status"];
          type: string;
        };
        ComputedFields: never;
        Insert: {
          capacity: number;
          created_at?: string;
          driver_user_id?: string | null;
          id?: string;
          park_id?: string | null;
          plate: string;
          status?: Database["public"]["Enums"]["vehicle_status"];
          type: string;
        };
        Update: {
          capacity?: number;
          created_at?: string;
          driver_user_id?: string | null;
          id?: string;
          park_id?: string | null;
          plate?: string;
          status?: Database["public"]["Enums"]["vehicle_status"];
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vehicles_park_id_fkey";
            columns: ["park_id"];
            isOneToOne: false;
            referencedRelation: "parks";
            referencedColumns: ["id"];
          },
        ];
      };
      waybill_events: {
        Row: {
          at: string;
          id: string;
          note: string | null;
          status: Database["public"]["Enums"]["waybill_status"];
          waybill_id: string;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          id?: string;
          note?: string | null;
          status: Database["public"]["Enums"]["waybill_status"];
          waybill_id: string;
        };
        Update: {
          at?: string;
          id?: string;
          note?: string | null;
          status?: Database["public"]["Enums"]["waybill_status"];
          waybill_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "waybill_events_waybill_id_fkey";
            columns: ["waybill_id"];
            isOneToOne: false;
            referencedRelation: "waybills";
            referencedColumns: ["id"];
          },
        ];
      };
      waybills: {
        Row: {
          code: string;
          created_at: string;
          description: string | null;
          driver_user_id: string | null;
          fee: number;
          from_city: string;
          id: string;
          receiver_address: string | null;
          receiver_name: string;
          receiver_phone: string;
          sender_address: string | null;
          sender_name: string;
          sender_phone: string;
          sender_user_id: string | null;
          status: Database["public"]["Enums"]["waybill_status"];
          to_city: string;
          trip_id: string | null;
          weight_kg: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description?: string | null;
          driver_user_id?: string | null;
          fee: number;
          from_city: string;
          id?: string;
          receiver_address?: string | null;
          receiver_name: string;
          receiver_phone: string;
          sender_address?: string | null;
          sender_name: string;
          sender_phone: string;
          sender_user_id?: string | null;
          status?: Database["public"]["Enums"]["waybill_status"];
          to_city: string;
          trip_id?: string | null;
          weight_kg: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string | null;
          driver_user_id?: string | null;
          fee?: number;
          from_city?: string;
          id?: string;
          receiver_address?: string | null;
          receiver_name?: string;
          receiver_phone?: string;
          sender_address?: string | null;
          sender_name?: string;
          sender_phone?: string;
          sender_user_id?: string | null;
          status?: Database["public"]["Enums"]["waybill_status"];
          to_city?: string;
          trip_id?: string | null;
          weight_kg?: number;
        };
        Relationships: [
          {
            foreignKeyName: "waybills_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      pilot_admin_booking_action: {
        Args: { _action: string; _booking_id: string; _note?: string; _payment_method?: string };
        Returns: string;
      };
      pilot_create_booking: {
        Args: {
          _contact_name: string;
          _contact_phone: string;
          _hold_minutes?: number;
          _passengers: Json;
          _seats: number[];
          _source: string;
          _trip_id: string;
        };
        Returns: {
          o_booking_id: string;
          o_hold_until: string;
          o_reference: string;
          o_total: number;
        }[];
      };
      pilot_expire_reservations: { Args: { _hold_minutes?: number }; Returns: number };
      pilot_record_payment: {
        Args: {
          _amount_naira: number;
          _fee_naira?: number;
          _method: string;
          _provider_ref: string;
          _reference: string;
        };
        Returns: string;
      };
      pilot_walkin_booking: {
        Args: {
          _fare_per_seat?: number;
          _note?: string;
          _passengers: Json;
          _seats: number[];
          _trip_id: string;
        };
        Returns: {
          o_booking_id: string;
          o_reference: string;
          o_total: number;
        }[];
      };
    };
    Enums: {
      app_role: "passenger" | "driver" | "park_staff" | "park_admin" | "super_admin";
      booking_channel: "online" | "walk_in";
      booking_status:
        | "reserved"
        | "paid"
        | "checked_in"
        | "boarded"
        | "completed"
        | "cancelled"
        | "refunded"
        | "no_show";
      park_status: "approved" | "pending" | "suspended";
      trip_status: "scheduled" | "boarding" | "departed" | "completed" | "cancelled";
      vehicle_status: "verified" | "pending" | "maintenance";
      verification_status: "verified" | "pending" | "suspended";
      waybill_status: "registered" | "picked_up" | "in_transit" | "delivered" | "cancelled";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["passenger", "driver", "park_staff", "park_admin", "super_admin"],
      booking_channel: ["online", "walk_in"],
      booking_status: [
        "reserved",
        "paid",
        "checked_in",
        "boarded",
        "completed",
        "cancelled",
        "refunded",
        "no_show",
      ],
      park_status: ["approved", "pending", "suspended"],
      trip_status: ["scheduled", "boarding", "departed", "completed", "cancelled"],
      vehicle_status: ["verified", "pending", "maintenance"],
      verification_status: ["verified", "pending", "suspended"],
      waybill_status: ["registered", "picked_up", "in_transit", "delivered", "cancelled"],
    },
  },
} as const;
