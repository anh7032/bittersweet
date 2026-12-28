
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "public": {
          Tables: {
            "auth_rate_limits": {
                  Row: {
                    "attempts": number,"bucket": string,"window_started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts": number,"bucket": string,"window_started_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"bucket"?: string,"window_started_at"?: string
                  }
                  Relationships: [

                  ]
                },"brands": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"slug": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"slug"?: string
                  }
                  Relationships: [

                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [

                  ]
                },"inspections": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"inspector_name": string,"kind": string,"note": string | null,"order_item_id": string,"photo_paths": string[],"product_name": string,"results": NonNullable<Json>,"serial": string | null,"variant_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"inspector_name": string,"kind": string,"note"?: string | null,"order_item_id": string,"photo_paths"?: string[],"product_name": string,"results": NonNullable<Json>,"serial"?: string | null,"variant_name": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"inspector_name"?: string,"kind"?: string,"note"?: string | null,"order_item_id"?: string,"photo_paths"?: string[],"product_name"?: string,"results"?: NonNullable<Json>,"serial"?: string | null,"variant_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspections_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    }
                  ]
                },"media": {
                  Row: {
                    "alt": string,"author": string,"created_at": string,"id": string,"kind": string,"license": string,"product_id": string,"sort_order": number,"source_url": string,"url": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt": string,"author": string,"created_at"?: string,"id"?: string,"kind"?: string,"license": string,"product_id": string,"sort_order"?: number,"source_url": string,"url": string,"variant_id"?: string | null
                  }
                  Update: {
                    "alt"?: string,"author"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"license"?: string,"product_id"?: string,"sort_order"?: number,"source_url"?: string,"url"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "created_at": string,"created_by": string | null,"from_status": Database["public"]['Enums']["order_status"],"id": number,"is_system": boolean,"note": string | null,"order_id": string,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"from_status": Database["public"]['Enums']["order_status"],"id"?: never,"is_system"?: boolean,"note"?: string | null,"order_id": string,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"from_status"?: Database["public"]['Enums']["order_status"],"id"?: never,"is_system"?: boolean,"note"?: string | null,"order_id"?: string,"to_status"?: Database["public"]['Enums']["order_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "id": string,"line_total": number,"order_id": string,"product_name": string,"quantity": number,"sku": string,"unit_price": number,"variant_id": string,"variant_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"line_total": number,"order_id": string,"product_name": string,"quantity": number,"sku": string,"unit_price": number,"variant_id": string,"variant_name": string
                  }
                  Update: {
                    "id"?: string,"line_total"?: number,"order_id"?: string,"product_name"?: string,"quantity"?: number,"sku"?: string,"unit_price"?: number,"variant_id"?: string,"variant_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variants"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "user_id": string | null,"recipient_name": string | null,"recipient_phone": string | null,"delivery": string | null,"address": string | null,"note": string | null,"shipping_fee": number,"is_demo": boolean,"code": string,"created_at": string,"expires_at": string | null,"id": string,"idempotency_key": string,"payment_method": Database["public"]['Enums']["payment_method"],"status": Database["public"]['Enums']["order_status"],"total": number,"payment_code": number,"payment_link_id": string | null,"checkout_url": string | null,"recipient_email": string | null,"confirmation_sent_at": string | null,"qr_code": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "user_id"?: string | null,"recipient_name"?: string | null,"recipient_phone"?: string | null,"delivery"?: string | null,"address"?: string | null,"note"?: string | null,"shipping_fee"?: number,"is_demo"?: boolean,"code": string,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"idempotency_key": string,"payment_method": Database["public"]['Enums']["payment_method"],"status": Database["public"]['Enums']["order_status"],"total": number,"payment_code"?: number,"payment_link_id"?: string | null,"checkout_url"?: string | null,"recipient_email"?: string | null,"confirmation_sent_at"?: string | null,"qr_code"?: string | null
                  }
                  Update: {
                    "user_id"?: string | null,"recipient_name"?: string | null,"recipient_phone"?: string | null,"delivery"?: string | null,"address"?: string | null,"note"?: string | null,"shipping_fee"?: number,"is_demo"?: boolean,"code"?: string,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"idempotency_key"?: string,"payment_method"?: Database["public"]['Enums']["payment_method"],"status"?: Database["public"]['Enums']["order_status"],"total"?: number,"payment_code"?: number,"payment_link_id"?: string | null,"checkout_url"?: string | null,"recipient_email"?: string | null,"confirmation_sent_at"?: string | null,"qr_code"?: string | null
                  }
                  Relationships: [

                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"id": number,"order_id": string,"paid_at": string,"reference": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: never,"order_id": string,"paid_at": string,"reference": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: never,"order_id"?: string,"paid_at"?: string,"reference"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "ship_size": string,"brand_id": string | null,"category_id": string,"created_at": string,"description": string | null,"id": string,"is_sample": boolean,"name": string,"price": number,"search_text": string,"slug": string,"specs": NonNullable<Json>,"status": Database["public"]['Enums']["product_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ship_size"?: string,"brand_id"?: string | null,"category_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_sample"?: boolean,"name": string,"price": number,"search_text"?: string,"slug": string,"specs"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["product_status"],"updated_at"?: string
                  }
                  Update: {
                    "ship_size"?: string,"brand_id"?: string | null,"category_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_sample"?: boolean,"name"?: string,"price"?: number,"search_text"?: string,"slug"?: string,"specs"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["product_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "address": string | null,"created_at": string,"full_name": string | null,"id": string,"phone": string | null,"role": Database["public"]['Enums']["user_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"]
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"]
                  }
                  Relationships: [

                  ]
                },"return_items": {
                  Row: {
                    "damaged_quantity": number | null,"id": string,"order_item_id": string,"quantity": number,"restock_quantity": number | null,"return_request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "damaged_quantity"?: number | null,"id"?: string,"order_item_id": string,"quantity": number,"restock_quantity"?: number | null,"return_request_id": string
                  }
                  Update: {
                    "damaged_quantity"?: number | null,"id"?: string,"order_item_id"?: string,"quantity"?: number,"restock_quantity"?: number | null,"return_request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "return_items_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "return_items_return_request_id_fkey"
      columns: ["return_request_id"]
isOneToOne: false
      referencedRelation: "return_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"return_requests": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"order_id": string,"photo_paths": string[],"reason": Database["public"]['Enums']["return_reason"],"receive_note": string | null,"received_at": string | null,"received_by": string | null,"refund_amount": number | null,"refund_method": Database["public"]['Enums']["refund_method"] | null,"refunded_at": string | null,"refunded_by": string | null,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["return_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description": string,"id"?: string,"order_id": string,"photo_paths"?: string[],"reason": Database["public"]['Enums']["return_reason"],"receive_note"?: string | null,"received_at"?: string | null,"received_by"?: string | null,"refund_amount"?: number | null,"refund_method"?: Database["public"]['Enums']["refund_method"] | null,"refunded_at"?: string | null,"refunded_by"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["return_status"]
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"order_id"?: string,"photo_paths"?: string[],"reason"?: Database["public"]['Enums']["return_reason"],"receive_note"?: string | null,"received_at"?: string | null,"received_by"?: string | null,"refund_amount"?: number | null,"refund_method"?: Database["public"]['Enums']["refund_method"] | null,"refunded_at"?: string | null,"refunded_by"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["return_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "return_requests_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_moves": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": number,"note": string | null,"order_id": string | null,"quantity": number,"reason": Database["public"]['Enums']["stock_move_reason"],"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: never,"note"?: string | null,"order_id"?: string | null,"quantity": number,"reason": Database["public"]['Enums']["stock_move_reason"],"variant_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: never,"note"?: string | null,"order_id"?: string | null,"quantity"?: number,"reason"?: Database["public"]['Enums']["stock_move_reason"],"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_moves_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_moves_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variants"
      referencedColumns: ["id"]
    }
                  ]
                },"units": {
                  Row: {
                    "condition": string,"created_at": string,"serial": string,"variant_id": string,"weight_grams": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "condition": string,"created_at"?: string,"serial": string,"variant_id": string,"weight_grams"?: number | null
                  }
                  Update: {
                    "condition"?: string,"created_at"?: string,"serial"?: string,"variant_id"?: string,"weight_grams"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "units_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: true
      referencedRelation: "variants"
      referencedColumns: ["id"]
    }
                  ]
                },"variants": {
                  Row: {
                    "color": string | null,"created_at": string,"id": string,"is_active": boolean,"name": string,"price": number,"product_id": string,"reserved": number,"size": string | null,"sku": string,"stock": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"price": number,"product_id": string,"reserved"?: number,"size"?: string | null,"sku": string,"stock"?: number
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"price"?: number,"product_id"?: string,"reserved"?: number,"size"?: string | null,"sku"?: string,"stock"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "change_order_status":
{ Args: { "p_from": Database["public"]['Enums']["order_status"],"p_note": string,"p_order_id": string,"p_staff": string,"p_to": Database["public"]['Enums']["order_status"] }; Returns: Json
                           },
"consume_auth_attempt":
{ Args: { "p_bucket": string,"p_max": number,"p_window_seconds": number }; Returns: Json
                           },
"create_order":
{ Args: { "p_idempotency_key": string,"p_items": Json,"p_payment_method": string }; Returns: Json
                           },
"create_unit":
{ Args: { "p_actor_id": string,"p_condition": string,"p_price": number,"p_product_id": string,"p_serial": string,"p_weight_grams": number | null }; Returns: string
                           },
"create_return_request":
{ Args: { "p_description": string,"p_items": Json,"p_order_id": string,"p_phone": string,"p_photo_paths": string[],"p_reason": Database["public"]['Enums']["return_reason"],"p_user_id": string | null }; Returns: Json
                           },
"delete_demo_orders":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"expire_orders":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"mark_paid":
{ Args: { "p_amount": number,"p_order_id": string,"p_paid_at": string,"p_reference": string }; Returns: Json
                           },
"mark_refunded":
{ Args: { "p_amount": number,"p_method": Database["public"]['Enums']["refund_method"],"p_return_id": string,"p_staff": string }; Returns: Json
                           },
"place_order":
{ Args: { "p_allow_sample"?: boolean,"p_expected_total": number,"p_idempotency_key": string,"p_items": Json,"p_payment_method": string,"p_recipient": Json,"p_shipping_fee": number }; Returns: Json
                           },
"product_search_text":
{ Args: { "p_brand": string,"p_category": string,"p_name": string }; Returns: string
                           },
"receive_return":
{ Args: { "p_items": Json,"p_note": string | null,"p_return_id": string,"p_staff": string }; Returns: Json
                           },
"restock_variant":
{ Args: { "p_actor_id": string,"p_note"?: string,"p_quantity": number,"p_variant_id": string }; Returns: Json
                           },
"review_return":
{ Args: { "p_decision": Database["public"]['Enums']["return_status"],"p_note": string | null,"p_return_id": string,"p_staff": string }; Returns: Json
                           },
"search_normalize":
{ Args: { "p_text": string }; Returns: string
                           },
"search_products":
{ Args: { "p_brand"?: string,"p_category"?: string,"p_in_stock"?: boolean,"p_page"?: number,"p_page_size"?: number,"p_price_max"?: number,"p_price_min"?: number,"p_query"?: string,"p_sort"?: string }; Returns: Json
                           },
"stocktake_variant":
{ Args: { "p_actor_id": string,"p_counted": number,"p_note": string,"p_variant_id": string }; Returns: Json
                           },
"switch_order_to_cod":
{ Args: { "p_order_id": string }; Returns: Json
                           },
"update_unit":
{ Args: { "p_condition": string,"p_product_id": string,"p_serial": string,"p_variant_id": string,"p_weight_grams": number | null }; Returns: undefined
                           }
          }
          Enums: {
            "order_status": "cho_thanh_toan"|"da_xac_nhan"|"dang_dong_goi"|"dang_giao"|"hoan_tat"|"het_han"|"da_huy"|"doi_tra"|"can_xu_ly","payment_method": "chuyen_khoan"|"cod","product_status": "draft"|"published"|"archived","refund_method": "chuyen_khoan"|"tien_mat","return_reason": "loi_ky_thuat"|"giao_sai"|"hu_khi_giao"|"doi_y"|"khac","return_status": "cho_duyet"|"da_duyet"|"tu_choi"|"da_nhan_hang"|"da_hoan_tien","stock_move_reason": "dat_hang"|"het_han"|"huy_don"|"nhap_hang"|"kiem_kho"|"doi_tra","user_role": "khach"|"nhan_vien"|"chu_tiem"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "order_status": ["cho_thanh_toan", "da_xac_nhan", "dang_dong_goi", "dang_giao", "hoan_tat", "het_han", "da_huy", "doi_tra", "can_xu_ly"],"payment_method": ["chuyen_khoan", "cod"],"product_status": ["draft", "published", "archived"],"refund_method": ["chuyen_khoan", "tien_mat"],"return_reason": ["loi_ky_thuat", "giao_sai", "hu_khi_giao", "doi_y", "khac"],"return_status": ["cho_duyet", "da_duyet", "tu_choi", "da_nhan_hang", "da_hoan_tien"],"stock_move_reason": ["dat_hang", "het_han", "huy_don", "nhap_hang", "kiem_kho", "doi_tra"],"user_role": ["khach", "nhan_vien", "chu_tiem"]
          }
        }
} as const
