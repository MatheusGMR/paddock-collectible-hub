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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ai_usage_logs: {
        Row: {
          cost_estimate_usd: number
          created_at: string
          function_name: string
          id: string
          input_tokens: number
          metadata: Json | null
          model: string
          output_tokens: number
          total_tokens: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cost_estimate_usd?: number
          created_at?: string
          function_name: string
          id?: string
          input_tokens?: number
          metadata?: Json | null
          model: string
          output_tokens?: number
          total_tokens?: never
          user_id?: string | null
        }
        Update: {
          cost_estimate_usd?: number
          created_at?: string
          function_name?: string
          id?: string
          input_tokens?: number
          metadata?: Json | null
          model?: string
          output_tokens?: number
          total_tokens?: never
          user_id?: string | null
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          created_at: string
          device_type: string | null
          duration_ms: number | null
          event_type: string
          id: string
          interaction_target: string | null
          interaction_type: string | null
          metadata: Json | null
          page_path: string
          page_title: string | null
          session_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_type?: string | null
          duration_ms?: number | null
          event_type: string
          id?: string
          interaction_target?: string | null
          interaction_type?: string | null
          metadata?: Json | null
          page_path: string
          page_title?: string | null
          session_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          device_type?: string | null
          duration_ms?: number | null
          event_type?: string
          id?: string
          interaction_target?: string | null
          interaction_type?: string | null
          metadata?: Json | null
          page_path?: string
          page_title?: string | null
          session_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          quantity: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          quantity?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          content_id: string
          content_snapshot: string | null
          content_type: string
          created_at: string
          details: string | null
          id: string
          reason: string
          reported_user_id: string | null
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_snapshot?: string | null
          content_type: string
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reported_user_id?: string | null
          reporter_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          content_id?: string
          content_snapshot?: string | null
          content_type?: string
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          id: string
          joined_at: string
          last_read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      feed_history: {
        Row: {
          content_key: string
          interest: number
          topics: string[]
          user_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          content_key: string
          interest?: number
          topics?: string[]
          user_id: string
          viewed_at?: string
        }
        Update: {
          content_key?: string
          interest?: number
          topics?: string[]
          user_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
          id?: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
          id?: string
        }
        Relationships: []
      }
      items: {
        Row: {
          collectible_color: string | null
          collectible_condition: string | null
          collectible_manufacturer: string | null
          collectible_notes: string | null
          collectible_origin: string | null
          collectible_scale: string | null
          collectible_series: string | null
          collectible_year: string | null
          created_at: string
          estimated_value_max: number | null
          estimated_value_min: number | null
          historical_fact: string | null
          id: string
          index_breakdown: Json | null
          music_selection_reason: string | null
          music_suggestion: string | null
          price_index: number | null
          rarity_tier: string | null
          real_car_brand: string
          real_car_model: string
          real_car_photos: Json | null
          real_car_year: string | null
        }
        ComputedFields: never
        Insert: {
          collectible_color?: string | null
          collectible_condition?: string | null
          collectible_manufacturer?: string | null
          collectible_notes?: string | null
          collectible_origin?: string | null
          collectible_scale?: string | null
          collectible_series?: string | null
          collectible_year?: string | null
          created_at?: string
          estimated_value_max?: number | null
          estimated_value_min?: number | null
          historical_fact?: string | null
          id?: string
          index_breakdown?: Json | null
          music_selection_reason?: string | null
          music_suggestion?: string | null
          price_index?: number | null
          rarity_tier?: string | null
          real_car_brand: string
          real_car_model: string
          real_car_photos?: Json | null
          real_car_year?: string | null
        }
        Update: {
          collectible_color?: string | null
          collectible_condition?: string | null
          collectible_manufacturer?: string | null
          collectible_notes?: string | null
          collectible_origin?: string | null
          collectible_scale?: string | null
          collectible_series?: string | null
          collectible_year?: string | null
          created_at?: string
          estimated_value_max?: number | null
          estimated_value_min?: number | null
          historical_fact?: string | null
          id?: string
          index_breakdown?: Json | null
          music_selection_reason?: string | null
          music_suggestion?: string | null
          price_index?: number | null
          rarity_tier?: string | null
          real_car_brand?: string
          real_car_model?: string
          real_car_photos?: Json | null
          real_car_year?: string | null
        }
        Relationships: []
      }
      listing_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          listing_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          listing_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          listing_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_events_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          created_at: string
          currency: string
          description: string | null
          external_url: string | null
          id: string
          image_url: string
          item_id: string | null
          price: number
          source: string
          source_country: string
          source_name: string
          status: string
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          description?: string | null
          external_url?: string | null
          id?: string
          image_url: string
          item_id?: string | null
          price: number
          source: string
          source_country?: string
          source_name: string
          status?: string
          title: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          currency?: string
          description?: string | null
          external_url?: string | null
          id?: string
          image_url?: string
          item_id?: string | null
          price?: number
          source?: string
          source_country?: string
          source_name?: string
          status?: string
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listings_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_sources: {
        Row: {
          category: string
          code: string
          country: string
          created_at: string
          id: string
          is_active: boolean
          logo_url: string | null
          name: string
          scrape_config: Json | null
          url: string
        }
        ComputedFields: never
        Insert: {
          category: string
          code: string
          country: string
          created_at?: string
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name: string
          scrape_config?: Json | null
          url: string
        }
        Update: {
          category?: string
          code?: string
          country?: string
          created_at?: string
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name?: string
          scrape_config?: Json | null
          url?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          read_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ml_ab_results: {
        Row: {
          created_at: string
          error_field: string | null
          id: string
          item_id: string | null
          model_used: string | null
          response_time_ms: number | null
          user_id: string | null
          variant_id: string | null
          was_successful: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_field?: string | null
          id?: string
          item_id?: string | null
          model_used?: string | null
          response_time_ms?: number | null
          user_id?: string | null
          variant_id?: string | null
          was_successful?: boolean | null
        }
        Update: {
          created_at?: string
          error_field?: string | null
          id?: string
          item_id?: string | null
          model_used?: string | null
          response_time_ms?: number | null
          user_id?: string | null
          variant_id?: string | null
          was_successful?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "ml_ab_results_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "ml_prompt_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      ml_corrections: {
        Row: {
          confidence_boost: number | null
          corrected_brand: string | null
          corrected_field: string
          corrected_manufacturer: string | null
          corrected_model: string | null
          corrected_scale: string | null
          corrected_year: string | null
          created_at: string
          id: string
          is_validated: boolean | null
          original_brand: string | null
          original_manufacturer: string | null
          original_model: string | null
          original_scale: string | null
          original_year: string | null
          reporter_ids: string[]
          times_used: number | null
          validation_count: number | null
          visual_cues: string | null
        }
        ComputedFields: never
        Insert: {
          confidence_boost?: number | null
          corrected_brand?: string | null
          corrected_field: string
          corrected_manufacturer?: string | null
          corrected_model?: string | null
          corrected_scale?: string | null
          corrected_year?: string | null
          created_at?: string
          id?: string
          is_validated?: boolean | null
          original_brand?: string | null
          original_manufacturer?: string | null
          original_model?: string | null
          original_scale?: string | null
          original_year?: string | null
          reporter_ids?: string[]
          times_used?: number | null
          validation_count?: number | null
          visual_cues?: string | null
        }
        Update: {
          confidence_boost?: number | null
          corrected_brand?: string | null
          corrected_field?: string
          corrected_manufacturer?: string | null
          corrected_model?: string | null
          corrected_scale?: string | null
          corrected_year?: string | null
          created_at?: string
          id?: string
          is_validated?: boolean | null
          original_brand?: string | null
          original_manufacturer?: string | null
          original_model?: string | null
          original_scale?: string | null
          original_year?: string | null
          reporter_ids?: string[]
          times_used?: number | null
          validation_count?: number | null
          visual_cues?: string | null
        }
        Relationships: []
      }
      ml_learned_patterns: {
        Row: {
          activated_at: string | null
          baseline_accuracy: number | null
          corrected_value: string | null
          correction_prompt: string
          created_at: string
          disabled_at: string | null
          disabled_reason: string | null
          distinct_reporters: number
          effectiveness_score: number | null
          eval_accuracy: number | null
          examples: Json | null
          id: string
          is_active: boolean
          last_occurrence: string | null
          occurrence_count: number | null
          original_value: string | null
          pattern_type: string
          source_field: string | null
          trigger_condition: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          baseline_accuracy?: number | null
          corrected_value?: string | null
          correction_prompt: string
          created_at?: string
          disabled_at?: string | null
          disabled_reason?: string | null
          distinct_reporters?: number
          effectiveness_score?: number | null
          eval_accuracy?: number | null
          examples?: Json | null
          id?: string
          is_active?: boolean
          last_occurrence?: string | null
          occurrence_count?: number | null
          original_value?: string | null
          pattern_type: string
          source_field?: string | null
          trigger_condition: string
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          baseline_accuracy?: number | null
          corrected_value?: string | null
          correction_prompt?: string
          created_at?: string
          disabled_at?: string | null
          disabled_reason?: string | null
          distinct_reporters?: number
          effectiveness_score?: number | null
          eval_accuracy?: number | null
          examples?: Json | null
          id?: string
          is_active?: boolean
          last_occurrence?: string | null
          occurrence_count?: number | null
          original_value?: string | null
          pattern_type?: string
          source_field?: string | null
          trigger_condition?: string
          updated_at?: string
        }
        Relationships: []
      }
      ml_learning_runs: {
        Row: {
          finished_at: string | null
          id: string
          started_at: string
          status: string
          summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          started_at?: string
          status?: string
          summary?: NonNullable<Json>
        }
        Update: {
          finished_at?: string | null
          id?: string
          started_at?: string
          status?: string
          summary?: NonNullable<Json>
        }
        Relationships: []
      }
      ml_prompt_variants: {
        Row: {
          accuracy_rate: number | null
          created_at: string
          description: string | null
          error_reports: number | null
          id: string
          is_active: boolean | null
          is_control: boolean | null
          name: string
          prompt_snippet: string
          successful_identifications: number | null
          target_field: string | null
          total_uses: number | null
        }
        ComputedFields: never
        Insert: {
          accuracy_rate?: number | null
          created_at?: string
          description?: string | null
          error_reports?: number | null
          id?: string
          is_active?: boolean | null
          is_control?: boolean | null
          name: string
          prompt_snippet: string
          successful_identifications?: number | null
          target_field?: string | null
          total_uses?: number | null
        }
        Update: {
          accuracy_rate?: number | null
          created_at?: string
          description?: string | null
          error_reports?: number | null
          id?: string
          is_active?: boolean | null
          is_control?: boolean | null
          name?: string
          prompt_snippet?: string
          successful_identifications?: number | null
          target_field?: string | null
          total_uses?: number | null
        }
        Relationships: []
      }
      news_articles: {
        Row: {
          category: string
          content: string | null
          fetched_at: string | null
          id: string
          image_url: string | null
          is_featured: boolean | null
          is_launch: boolean | null
          language: string | null
          published_at: string | null
          source_logo: string | null
          source_name: string
          source_url: string
          subcategory: string | null
          summary: string | null
          tags: string[] | null
          title: string
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          category: string
          content?: string | null
          fetched_at?: string | null
          id?: string
          image_url?: string | null
          is_featured?: boolean | null
          is_launch?: boolean | null
          language?: string | null
          published_at?: string | null
          source_logo?: string | null
          source_name: string
          source_url: string
          subcategory?: string | null
          summary?: string | null
          tags?: string[] | null
          title: string
          view_count?: number | null
        }
        Update: {
          category?: string
          content?: string | null
          fetched_at?: string | null
          id?: string
          image_url?: string | null
          is_featured?: boolean | null
          is_launch?: boolean | null
          language?: string | null
          published_at?: string | null
          source_logo?: string | null
          source_name?: string
          source_url?: string
          subcategory?: string | null
          summary?: string | null
          tags?: string[] | null
          title?: string
          view_count?: number | null
        }
        Relationships: []
      }
      news_sources: {
        Row: {
          category: string
          code: string
          created_at: string | null
          fetch_method: string | null
          id: string
          is_active: boolean | null
          language: string | null
          last_fetched_at: string | null
          logo_url: string | null
          name: string
          rss_url: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          category: string
          code: string
          created_at?: string | null
          fetch_method?: string | null
          id?: string
          is_active?: boolean | null
          language?: string | null
          last_fetched_at?: string | null
          logo_url?: string | null
          name: string
          rss_url?: string | null
          url: string
        }
        Update: {
          category?: string
          code?: string
          created_at?: string | null
          fetch_method?: string | null
          id?: string
          is_active?: boolean | null
          language?: string | null
          last_fetched_at?: string | null
          logo_url?: string | null
          name?: string
          rss_url?: string | null
          url?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          is_read: boolean
          listing_id: string | null
          message: string | null
          post_id: string | null
          sale_id: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          is_read?: boolean
          listing_id?: string | null
          message?: string | null
          post_id?: string | null
          sale_id?: string | null
          type: string
          user_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          is_read?: boolean
          listing_id?: string | null
          message?: string | null
          post_id?: string | null
          sale_id?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      order_push_events: {
        Row: {
          attempts: number
          audience: string
          available_at: string
          body: string
          created_at: string
          event_key: string
          id: string
          locked_until: string | null
          sale_id: string
          sent_at: string | null
          state: string
          title: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          audience: string
          available_at?: string
          body: string
          created_at?: string
          event_key: string
          id?: string
          locked_until?: string | null
          sale_id: string
          sent_at?: string | null
          state?: string
          title: string
          url: string
          user_id: string
        }
        Update: {
          attempts?: number
          audience?: string
          available_at?: string
          body?: string
          created_at?: string
          event_key?: string
          id?: string
          locked_until?: string | null
          sale_id?: string
          sent_at?: string | null
          state?: string
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_push_events_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      post_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          likes_count: number
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          likes_count?: number
          post_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          likes_count?: number
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          caption: string | null
          collection_item_id: string | null
          comments_count: number
          created_at: string
          id: string
          image_url: string
          likes_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          collection_item_id?: string | null
          comments_count?: number
          created_at?: string
          id?: string
          image_url: string
          likes_count?: number
          user_id: string
        }
        Update: {
          caption?: string | null
          collection_item_id?: string | null
          comments_count?: number
          created_at?: string
          id?: string
          image_url?: string
          likes_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_collection_item_id_fkey"
            columns: ["collection_item_id"]
            isOneToOne: false
            referencedRelation: "user_collection"
            referencedColumns: ["id"]
          },
        ]
      }
      price_estimates: {
        Row: {
          created_at: string
          currency: string
          id: string
          item_id: string
          notes: string | null
          price_brl: number | null
          price_max_brl: number | null
          price_min_brl: number | null
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          id?: string
          item_id: string
          notes?: string | null
          price_brl?: number | null
          price_max_brl?: number | null
          price_min_brl?: number | null
          source?: string
          user_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          item_id?: string
          notes?: string | null
          price_brl?: number | null
          price_max_brl?: number | null
          price_min_brl?: number | null
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_estimates_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address_complement: string | null
          address_neighborhood: string | null
          address_number: string | null
          address_state: string | null
          address_street: string | null
          address_zip: string | null
          avatar_url: string | null
          bio: string | null
          city: string | null
          created_at: string
          document_number: string | null
          id: string
          is_seller: boolean
          phone: string | null
          show_collection_value: boolean
          terms_accepted_at: string | null
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          address_complement?: string | null
          address_neighborhood?: string | null
          address_number?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zip?: string | null
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          created_at?: string
          document_number?: string | null
          id?: string
          is_seller?: boolean
          phone?: string | null
          show_collection_value?: boolean
          terms_accepted_at?: string | null
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          address_complement?: string | null
          address_neighborhood?: string | null
          address_number?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zip?: string | null
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          created_at?: string
          document_number?: string | null
          id?: string
          is_seller?: boolean
          phone?: string | null
          show_collection_value?: boolean
          terms_accepted_at?: string | null
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      push_campaigns: {
        Row: {
          audience: NonNullable<Json>
          body: string
          click_count: number
          created_at: string
          created_by: string | null
          failed_count: number
          id: string
          image_url: string | null
          scheduled_at: string | null
          sent_at: string | null
          sent_count: number
          status: string
          target_count: number
          title: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          audience?: NonNullable<Json>
          body: string
          click_count?: number
          created_at?: string
          created_by?: string | null
          failed_count?: number
          id?: string
          image_url?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          sent_count?: number
          status?: string
          target_count?: number
          title: string
          updated_at?: string
          url?: string
        }
        Update: {
          audience?: NonNullable<Json>
          body?: string
          click_count?: number
          created_at?: string
          created_by?: string | null
          failed_count?: number
          id?: string
          image_url?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          sent_count?: number
          status?: string
          target_count?: number
          title?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      push_deliveries: {
        Row: {
          campaign_id: string | null
          clicked_at: string | null
          created_at: string
          id: string
          ref_key: string | null
          status: string
          trigger_key: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          clicked_at?: string | null
          created_at?: string
          id?: string
          ref_key?: string | null
          status?: string
          trigger_key?: string | null
          user_id?: string | null
        }
        Update: {
          campaign_id?: string | null
          clicked_at?: string | null
          created_at?: string
          id?: string
          ref_key?: string | null
          status?: string
          trigger_key?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_deliveries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "push_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      push_settings: {
        Row: {
          id: number
          last_event_scan: string
          max_per_day: number
          quiet_end: number
          quiet_start: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          last_event_scan?: string
          max_per_day?: number
          quiet_end?: number
          quiet_start?: number
          updated_at?: string
        }
        Update: {
          id?: number
          last_event_scan?: string
          max_per_day?: number
          quiet_end?: number
          quiet_start?: number
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string | null
          endpoint: string
          id: string
          p256dh: string
          topics: string[] | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string | null
          endpoint: string
          id?: string
          p256dh: string
          topics?: string[] | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          auth?: string
          created_at?: string | null
          endpoint?: string
          id?: string
          p256dh?: string
          topics?: string[] | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      push_triggers: {
        Row: {
          body: string
          click_count: number
          created_at: string
          description: string | null
          enabled: boolean
          key: string
          label: string
          sent_count: number
          title: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          body: string
          click_count?: number
          created_at?: string
          description?: string | null
          enabled?: boolean
          key: string
          label: string
          sent_count?: number
          title: string
          updated_at?: string
          url?: string
        }
        Update: {
          body?: string
          click_count?: number
          created_at?: string
          description?: string | null
          enabled?: boolean
          key?: string
          label?: string
          sent_count?: number
          title?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      sales: {
        Row: {
          buyer_delivery: Json | null
          buyer_id: string
          buyer_received_at: string | null
          created_at: string
          currency: string
          garage_item_id: string | null
          id: string
          listing_id: string
          paid_out_at: string | null
          platform_fee_fixed: number
          platform_fee_percent: number
          platform_fee_total: number
          sale_price: number
          seller_id: string
          seller_net: number
          shipping_photo_url: string | null
          shipping_status: string
          status: string
          stripe_session_id: string | null
          tracking_code: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_delivery?: Json | null
          buyer_id: string
          buyer_received_at?: string | null
          created_at?: string
          currency?: string
          garage_item_id?: string | null
          id?: string
          listing_id: string
          paid_out_at?: string | null
          platform_fee_fixed?: number
          platform_fee_percent?: number
          platform_fee_total: number
          sale_price: number
          seller_id: string
          seller_net: number
          shipping_photo_url?: string | null
          shipping_status?: string
          status?: string
          stripe_session_id?: string | null
          tracking_code?: string | null
        }
        Update: {
          buyer_delivery?: Json | null
          buyer_id?: string
          buyer_received_at?: string | null
          created_at?: string
          currency?: string
          garage_item_id?: string | null
          id?: string
          listing_id?: string
          paid_out_at?: string | null
          platform_fee_fixed?: number
          platform_fee_percent?: number
          platform_fee_total?: number
          sale_price?: number
          seller_id?: string
          seller_net?: number
          shipping_photo_url?: string | null
          shipping_status?: string
          status?: string
          stripe_session_id?: string | null
          tracking_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_garage_item_id_fkey"
            columns: ["garage_item_id"]
            isOneToOne: false
            referencedRelation: "user_collection"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      scan_feedback: {
        Row: {
          created_at: string
          error_correction: string | null
          error_field: string | null
          feedback_type: string
          id: string
          item_id: string | null
          original_value: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_correction?: string | null
          error_field?: string | null
          feedback_type: string
          id?: string
          item_id?: string | null
          original_value?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error_correction?: string | null
          error_field?: string | null
          feedback_type?: string
          id?: string
          item_id?: string | null
          original_value?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scan_feedback_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      scanner_error_logs: {
        Row: {
          created_at: string
          error_message: string | null
          error_type: string
          function_name: string
          id: string
          metadata: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          error_type: string
          function_name: string
          id?: string
          metadata?: Json | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          error_type?: string
          function_name?: string
          id?: string
          metadata?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      scanner_reference_catalog: {
        Row: {
          aliases: string[]
          created_at: string
          id: string
          is_active: boolean
          lines: string[]
          manufacturer: string
          source: string
          typical_scales: string[]
          visual_cues: string | null
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          created_at?: string
          id?: string
          is_active?: boolean
          lines?: string[]
          manufacturer: string
          source?: string
          typical_scales?: string[]
          visual_cues?: string | null
        }
        Update: {
          aliases?: string[]
          created_at?: string
          id?: string
          is_active?: boolean
          lines?: string[]
          manufacturer?: string
          source?: string
          typical_scales?: string[]
          visual_cues?: string | null
        }
        Relationships: []
      }
      seller_details: {
        Row: {
          address_city: string | null
          address_complement: string | null
          address_country: string | null
          address_neighborhood: string | null
          address_number: string | null
          address_state: string | null
          address_street: string | null
          address_zip: string | null
          bank_account: string | null
          bank_account_type: string | null
          bank_agency: string | null
          bank_name: string | null
          business_name: string | null
          created_at: string
          document_number: string | null
          id: string
          phone: string | null
          pix_key: string | null
          stripe_account_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_city?: string | null
          address_complement?: string | null
          address_country?: string | null
          address_neighborhood?: string | null
          address_number?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zip?: string | null
          bank_account?: string | null
          bank_account_type?: string | null
          bank_agency?: string | null
          bank_name?: string | null
          business_name?: string | null
          created_at?: string
          document_number?: string | null
          id?: string
          phone?: string | null
          pix_key?: string | null
          stripe_account_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address_city?: string | null
          address_complement?: string | null
          address_country?: string | null
          address_neighborhood?: string | null
          address_number?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zip?: string | null
          bank_account?: string | null
          bank_account_type?: string | null
          bank_agency?: string | null
          bank_name?: string | null
          business_name?: string | null
          created_at?: string
          document_number?: string | null
          id?: string
          phone?: string | null
          pix_key?: string | null
          stripe_account_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      senn_alerts: {
        Row: {
          body: string
          created_at: string
          group_id: string
          id: string
          message_key: string
          price_brl: number | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          group_id: string
          id?: string
          message_key: string
          price_brl?: number | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          message_key?: string
          price_brl?: number | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "senn_alerts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "senn_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "senn_alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      senn_events: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          id: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          summary: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "senn_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      senn_group_memberships: {
        Row: {
          group_id: string
          id: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          user_id: string
          verified_at?: string
        }
        Update: {
          group_id?: string
          id?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "senn_group_memberships_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "senn_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "senn_group_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      senn_groups: {
        Row: {
          consent_confirmed: boolean
          created_at: string
          enabled: boolean
          id: string
          name: string
          remote_jid: string
        }
        ComputedFields: never
        Insert: {
          consent_confirmed?: boolean
          created_at?: string
          enabled?: boolean
          id?: string
          name: string
          remote_jid: string
        }
        Update: {
          consent_confirmed?: boolean
          created_at?: string
          enabled?: boolean
          id?: string
          name?: string
          remote_jid?: string
        }
        Relationships: []
      }
      senn_operators: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "senn_operators_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      senn_preferences: {
        Row: {
          alerts_enabled: boolean
          brands: string[]
          consent_at: string | null
          manufacturers: string[]
          preferred_name: string
          scales: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alerts_enabled?: boolean
          brands?: string[]
          consent_at?: string | null
          manufacturers?: string[]
          preferred_name?: string
          scales?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          alerts_enabled?: boolean
          brands?: string[]
          consent_at?: string | null
          manufacturers?: string[]
          preferred_name?: string
          scales?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "senn_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      senn_readings: {
        Row: {
          created_at: string
          group_id: string
          id: string
          manufacturer: string | null
          message_key: string
          model: string | null
          outcome: string
          price_brl: number | null
          scale: string | null
          summary: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          manufacturer?: string | null
          message_key: string
          model?: string | null
          outcome?: string
          price_brl?: number | null
          scale?: string | null
          summary: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          manufacturer?: string | null
          message_key?: string
          model?: string | null
          outcome?: string
          price_brl?: number | null
          scale?: string | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "senn_readings_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "senn_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      senn_settings: {
        Row: {
          id: number
          instance_name: string
          paused: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          instance_name?: string
          paused?: boolean
          updated_at?: string
        }
        Update: {
          id?: number
          instance_name?: string
          paused?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      senn_wishes: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          manufacturer: string
          max_price_brl: number | null
          model: string
          scale: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          manufacturer?: string
          max_price_brl?: number | null
          model: string
          scale?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          manufacturer?: string
          max_price_brl?: number | null
          model?: string
          scale?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "senn_wishes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_collection: {
        Row: {
          acquired_at: string | null
          created_at: string
          id: string
          image_url: string | null
          is_pinned: boolean
          item_id: string
          notes: string | null
          original_image_url: string | null
          pinned_at: string | null
          user_context: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_pinned?: boolean
          item_id: string
          notes?: string | null
          original_image_url?: string | null
          pinned_at?: string | null
          user_context?: Json | null
          user_id: string
        }
        Update: {
          acquired_at?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_pinned?: boolean
          item_id?: string
          notes?: string | null
          original_image_url?: string | null
          pinned_at?: string | null
          user_context?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_collection_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      user_moderation: {
        Row: {
          blocked: boolean
          reason: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked?: boolean
          reason?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          blocked?: boolean
          reason?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_news_preferences: {
        Row: {
          categories: string[] | null
          created_at: string | null
          id: string
          language: string | null
          notifications_enabled: boolean | null
          push_enabled: boolean | null
          sources: string[] | null
          subcategories: string[] | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          categories?: string[] | null
          created_at?: string | null
          id?: string
          language?: string | null
          notifications_enabled?: boolean | null
          push_enabled?: boolean | null
          sources?: string[] | null
          subcategories?: string[] | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          categories?: string[] | null
          created_at?: string | null
          id?: string
          language?: string | null
          notifications_enabled?: boolean | null
          push_enabled?: boolean | null
          sources?: string[] | null
          subcategories?: string[] | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          challenge_completed_at: string | null
          challenge_rewarded: boolean | null
          challenge_target: number | null
          created_at: string
          discount_applied: boolean | null
          id: string
          status: string
          stripe_customer_id: string | null
          subscription_id: string | null
          trial_ends_at: string
          trial_started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_completed_at?: string | null
          challenge_rewarded?: boolean | null
          challenge_target?: number | null
          created_at?: string
          discount_applied?: boolean | null
          id?: string
          status?: string
          stripe_customer_id?: string | null
          subscription_id?: string | null
          trial_ends_at?: string
          trial_started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          challenge_completed_at?: string | null
          challenge_rewarded?: boolean | null
          challenge_target?: number | null
          created_at?: string
          discount_applied?: boolean | null
          id?: string
          status?: string
          stripe_customer_id?: string | null
          subscription_id?: string | null
          trial_ends_at?: string
          trial_started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_deletion_files: {
        Args: { p_user_id: string }
        Returns: {
          bucket_id: string
          name: string
        }[]
      }
      activate_seller_profile: {
        Args: {
          p_business_name?: string
          p_city?: string
          p_document?: string
          p_state?: string
        }
        Returns: undefined
      }
      blocked_user_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      check_email_exists: { Args: { p_email: string }; Returns: Json }
      claim_order_push_events: {
        Args: { p_sale?: string }
        Returns: {
          attempts: number
          audience: string
          available_at: string
          body: string
          created_at: string
          event_key: string
          id: string
          locked_until: string | null
          sale_id: string
          sent_at: string | null
          state: string
          title: string
          url: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "order_push_events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_purchase_delivery: {
        Args: { p_buyer: string; p_delivery: Json; p_sale: string }
        Returns: undefined
      }
      confirm_purchase_received: {
        Args: { p_sale: string }
        Returns: undefined
      }
      current_user_conversation_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      delete_account_data: { Args: { p_user_id: string }; Returns: undefined }
      enqueue_order_status_push: {
        Args: { p_event: string; p_sale: string }
        Returns: undefined
      }
      finalize_marketplace_purchase: {
        Args: {
          p_buyer: string
          p_delivery: Json
          p_records: Json
          p_session: string
        }
        Returns: Json
      }
      find_or_create_conversation: {
        Args: { other_user_id: string }
        Returns: string
      }
      get_active_patterns: {
        Args: { p_limit?: number }
        Returns: {
          correction_prompt: string
          effectiveness_score: number
          pattern_type: string
          trigger_condition: string
        }[]
      }
      get_admin_ai_usage_stats: { Args: { days_back?: number }; Returns: Json }
      get_admin_kpis: { Args: { days_back?: number }; Returns: Json }
      get_admin_marketplace_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_admin_page_analytics: { Args: { days_back?: number }; Returns: Json }
      get_admin_scanner_learning: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_admin_scanner_performance: {
        Args: { days_back?: number }
        Returns: Json
      }
      get_admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_admin_subscription_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_admin_user_growth: { Args: Record<PropertyKey, never>; Returns: Json }
      get_admin_users: { Args: Record<PropertyKey, never>; Returns: Json }
      get_feed_history: { Args: Record<PropertyKey, never>; Returns: Json }
      get_push_audience: {
        Args: { p_audience: Json }
        Returns: {
          user_id: string
        }[]
      }
      get_refined_market_value: { Args: { p_item_id: string }; Returns: Json }
      get_relevant_corrections: {
        Args: { p_brand?: string; p_limit?: number; p_manufacturer?: string }
        Returns: {
          confidence_boost: number
          corrected_brand: string
          corrected_manufacturer: string
          corrected_model: string
          original_brand: string
          original_manufacturer: string
          original_model: string
          visual_cues: string
        }[]
      }
      get_seller_customers: { Args: { p_seller_id: string }; Returns: Json }
      get_seller_inventory: { Args: { p_seller_id: string }; Returns: Json }
      get_seller_listing_analytics: {
        Args: { p_seller_id: string }
        Returns: Json
      }
      get_seller_receivables: { Args: { p_seller_id: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hidden_user_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_senn_operator: { Args: Record<PropertyKey, never>; Returns: boolean }
      listing_has_real_photo: { Args: { _url: string }; Returns: boolean }
      mark_push_clicked: { Args: { p_delivery_id: string }; Returns: undefined }
      purchased_listing_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      record_ab_result: {
        Args: {
          p_error_field?: string
          p_item_id?: string
          p_model_used?: string
          p_response_time_ms?: number
          p_user_id?: string
          p_variant_id: string
          p_was_successful?: boolean
        }
        Returns: string
      }
      record_feed_view: {
        Args: { p_interest?: number; p_key: string; p_topics: string[] }
        Returns: undefined
      }
      reported_content_ids: { Args: { p_type: string }; Returns: string[] }
      resolve_content_report: {
        Args: { p_action: string; p_report: string }
        Returns: undefined
      }
      resolve_scan_outcome: {
        Args: {
          p_error_field?: string
          p_success: boolean
          p_user_id: string
          p_variant_id?: string
        }
        Returns: undefined
      }
      select_prompt_variant: {
        Args: Record<PropertyKey, never>
        Returns: {
          prompt_snippet: string
          variant_id: string
          variant_name: string
        }[]
      }
      set_scanner_lesson_active: {
        Args: { p_active: boolean; p_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
