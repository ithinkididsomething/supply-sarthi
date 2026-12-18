export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppRole =
  | 'admin'
  | 'warehouse_manager'
  | 'inventory_staff'
  | 'logistics_staff'
  | 'viewer';

export type MembershipStatus = 'active' | 'invited' | 'disabled';
export type WarehouseStatus = 'active' | 'inactive';
export type LocationType = 'zone' | 'aisle' | 'rack' | 'shelf' | 'bin';
export type LocationStatus = 'active' | 'inactive' | 'full';
export type MovementType =
  | 'receipt'
  | 'putaway'
  | 'transfer'
  | 'dispatch'
  | 'return'
  | 'adjustment'
  | 'damage'
  | 'correction';

export interface Database {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          organization_code: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          organization_code: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          organization_code?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          auth_user_id: string;
          full_name: string;
          email: string;
          phone: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          auth_user_id: string;
          full_name?: string;
          email: string;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          auth_user_id?: string;
          full_name?: string;
          email?: string;
          phone?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      memberships: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: AppRole;
          status: MembershipStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role?: AppRole;
          status?: MembershipStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string;
          role?: AppRole;
          status?: MembershipStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          details: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          details?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string | null;
          action?: string;
          entity_type?: string;
          entity_id?: string | null;
          details?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      warehouses: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          warehouse_code: string;
          address: string;
          latitude: number | null;
          longitude: number | null;
          status: WarehouseStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          warehouse_code: string;
          address?: string;
          latitude?: number | null;
          longitude?: number | null;
          status?: WarehouseStatus;
        };
        Update: {
          name?: string;
          warehouse_code?: string;
          address?: string;
          latitude?: number | null;
          longitude?: number | null;
          status?: WarehouseStatus;
        };
        Relationships: [];
      };
      locations: {
        Row: {
          id: string;
          organization_id: string;
          warehouse_id: string;
          parent_location_id: string | null;
          location_code: string;
          location_name: string;
          location_type: LocationType;
          capacity: number | null;
          status: LocationStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          warehouse_id: string;
          parent_location_id?: string | null;
          location_code: string;
          location_name: string;
          location_type?: LocationType;
          capacity?: number | null;
          status?: LocationStatus;
        };
        Update: {
          parent_location_id?: string | null;
          location_code?: string;
          location_name?: string;
          location_type?: LocationType;
          capacity?: number | null;
          status?: LocationStatus;
        };
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          organization_id: string;
          sku: string;
          name: string;
          category: string;
          description: string;
          unit_of_measurement: string;
          barcode: string | null;
          image_url: string | null;
          reorder_level: number | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          sku: string;
          name: string;
          category?: string;
          description?: string;
          unit_of_measurement?: string;
          barcode?: string | null;
          image_url?: string | null;
          reorder_level?: number | null;
          is_active?: boolean;
        };
        Update: {
          sku?: string;
          name?: string;
          category?: string;
          description?: string;
          unit_of_measurement?: string;
          barcode?: string | null;
          image_url?: string | null;
          reorder_level?: number | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      batches: {
        Row: {
          id: string;
          organization_id: string;
          product_id: string;
          batch_number: string;
          manufacturing_date: string | null;
          expiry_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          product_id: string;
          batch_number: string;
          manufacturing_date?: string | null;
          expiry_date?: string | null;
        };
        Update: {
          batch_number?: string;
          manufacturing_date?: string | null;
          expiry_date?: string | null;
        };
        Relationships: [];
      };
      stock_balances: {
        Row: {
          id: string;
          organization_id: string;
          warehouse_id: string;
          location_id: string;
          product_id: string;
          batch_id: string;
          quantity_on_hand: number;
          quantity_reserved: number;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      stock_movements: {
        Row: {
          id: string;
          organization_id: string;
          operation_id: string;
          product_id: string;
          batch_id: string;
          quantity: number;
          movement_type: MovementType;
          source_location_id: string | null;
          destination_location_id: string | null;
          reference_type: string | null;
          reference_id: string | null;
          reversed_movement_id: string | null;
          performed_by: string | null;
          reason: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      expected_receipts: {
        Row: {
          id: string;
          organization_id: string;
          warehouse_id: string;
          product_id: string;
          batch_id: string | null;
          quantity: number;
          status: 'expected' | 'received' | 'cancelled';
          expected_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          warehouse_id: string;
          product_id: string;
          batch_id?: string | null;
          quantity: number;
          status?: 'expected' | 'received' | 'cancelled';
          expected_at?: string | null;
        };
        Update: {
          status?: 'expected' | 'received' | 'cancelled';
          quantity?: number;
          expected_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      inventory_overview: {
        Row: {
          organization_id: string;
          warehouse_id: string;
          warehouse_name: string;
          location_id: string;
          location_code: string;
          product_id: string;
          sku: string;
          product_name: string;
          reorder_level: number | null;
          batch_id: string;
          batch_number: string;
          expiry_date: string | null;
          quantity_on_hand: number;
          quantity_reserved: number;
          quantity_available: number;
          quantity_incoming: number;
        };
        Relationships: [];
      };
      location_occupancy: {
        Row: {
          location_id: string;
          organization_id: string;
          warehouse_id: string;
          warehouse_name: string;
          location_code: string;
          location_name: string;
          location_type: LocationType;
          capacity: number | null;
          status: LocationStatus;
          total_on_hand: number;
          occupancy_pct: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      get_my_context: {
        Args: Record<string, never>;
        Returns: Json;
      };
      create_organization: {
        Args: { p_name: string; p_code?: string | null };
        Returns: Database['public']['Tables']['organizations']['Row'];
      };
      update_organization: {
        Args: { p_org_id: string; p_name: string };
        Returns: Database['public']['Tables']['organizations']['Row'];
      };
      set_member_role: {
        Args: { p_org_id: string; p_target_user_id: string; p_role: AppRole };
        Returns: Database['public']['Tables']['memberships']['Row'];
      };
      set_member_status: {
        Args: { p_org_id: string; p_target_user_id: string; p_status: MembershipStatus };
        Returns: Database['public']['Tables']['memberships']['Row'];
      };
      log_audit: {
        Args: {
          p_org_id: string;
          p_action: string;
          p_entity_type: string;
          p_entity_id?: string | null;
          p_details?: Json;
        };
        Returns: string;
      };
      receive_stock: {
        Args: {
          p_product_id: string;
          p_batch_id: string;
          p_location_id: string;
          p_quantity: number;
          p_operation_id: string;
          p_reason?: string;
          p_reference_type?: string | null;
          p_reference_id?: string | null;
        };
        Returns: Database['public']['Tables']['stock_movements']['Row'];
      };
      transfer_stock: {
        Args: {
          p_source_location_id: string;
          p_destination_location_id: string;
          p_batch_id: string;
          p_quantity: number;
          p_operation_id: string;
          p_reason?: string;
        };
        Returns: Database['public']['Tables']['stock_movements']['Row'];
      };
      adjust_stock: {
        Args: {
          p_location_id: string;
          p_batch_id: string;
          p_delta: number;
          p_operation_id: string;
          p_reason: string;
        };
        Returns: Database['public']['Tables']['stock_movements']['Row'];
      };
      reverse_movement: {
        Args: {
          p_movement_id: string;
          p_operation_id: string;
          p_reason: string;
        };
        Returns: Database['public']['Tables']['stock_movements']['Row'];
      };
      stock_movements_page: {
        Args: {
          p_org_id: string;
          p_product_id?: string | null;
          p_movement_type?: MovementType | null;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Array<{
          id: string;
          operation_id: string;
          product_id: string;
          sku: string;
          product_name: string;
          batch_id: string;
          batch_number: string;
          quantity: number;
          movement_type: MovementType;
          source_location_id: string | null;
          source_location_code: string | null;
          destination_location_id: string | null;
          destination_location_code: string | null;
          reversed_movement_id: string | null;
          reason: string;
          created_at: string;
          total_count: number;
        }>;
      };
    };
    Enums: {
      app_role: AppRole;
      membership_status: MembershipStatus;
      warehouse_status: WarehouseStatus;
      location_type: LocationType;
      location_status: LocationStatus;
      movement_type: MovementType;
    };
    CompositeTypes: Record<string, never>;
  };
}
