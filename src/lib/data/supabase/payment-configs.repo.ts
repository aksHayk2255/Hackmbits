import type { SupabaseClient } from "@supabase/supabase-js";
import type { EntityId, PaymentConfigRecord } from "../../types";
import type { PaymentConfigsRepository, PaymentConfigWriteInput } from "../contracts";
import type { SupabasePaymentConfigRow } from "../../supabase/types";
import { throwMappedSupabaseError } from "./helpers";

function mapConfig(row: SupabasePaymentConfigRow): PaymentConfigRecord {
  return {
    id: row.id,
    event_id: row.event_id,
    label: row.label,
    upi_id: row.upi_id,
    upi_payee_name: row.upi_payee_name,
    bank_account_name: row.bank_account_name,
    bank_account_number: row.bank_account_number,
    bank_ifsc: row.bank_ifsc,
    bank_name: row.bank_name,
    instructions: row.instructions,
    is_dummy: row.is_dummy ? 1 : 0,
    active: row.active ? 1 : 0,
    updated_at: row.updated_at,
  };
}

export function createSupabasePaymentConfigsRepository(
  getClient: () => SupabaseClient
): PaymentConfigsRepository {
  return {
    async findActiveForEvent(eventId?: EntityId | null): Promise<PaymentConfigRecord | null> {
      const client = getClient();
      if (eventId !== undefined && eventId !== null) {
        const { data, error } = await client
          .from("payment_configs")
          .select("*")
          .eq("event_id", String(eventId))
          .eq("active", true)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throwMappedSupabaseError("paymentConfigs.findActiveSpecific", error);
        if (data) return mapConfig(data as SupabasePaymentConfigRow);
      }

      const { data: fallback, error: fErr } = await client
        .from("payment_configs")
        .select("*")
        .is("event_id", null)
        .eq("active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (fErr) throwMappedSupabaseError("paymentConfigs.findActiveGlobal", fErr);
      if (fallback) return mapConfig(fallback as SupabasePaymentConfigRow);

      const { data: anyRow, error: aErr } = await client
        .from("payment_configs")
        .select("*")
        .order("active", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (aErr) throwMappedSupabaseError("paymentConfigs.findActiveAny", aErr);
      return anyRow ? mapConfig(anyRow as SupabasePaymentConfigRow) : null;
    },

    async listAll(): Promise<PaymentConfigRecord[]> {
      const client = getClient();
      const { data, error } = await client
        .from("payment_configs")
        .select("*")
        .order("active", { ascending: false })
        .order("updated_at", { ascending: true });
      if (error) throwMappedSupabaseError("paymentConfigs.listAll", error);
      return ((data || []) as SupabasePaymentConfigRow[]).map(mapConfig);
    },

    async upsert(d: PaymentConfigWriteInput): Promise<string> {
      const client = getClient();
      const payload = {
        event_id: d.event_id ? String(d.event_id) : null,
        label: d.label,
        upi_id: d.upi_id,
        upi_payee_name: d.upi_payee_name,
        bank_account_name: d.bank_account_name,
        bank_account_number: d.bank_account_number,
        bank_ifsc: d.bank_ifsc,
        bank_name: d.bank_name,
        instructions: d.instructions,
        is_dummy: d.is_dummy,
        active: d.active,
      };

      if (d.id !== undefined) {
        const { error } = await client
          .from("payment_configs")
          .update(payload)
          .eq("id", String(d.id));
        if (error) throwMappedSupabaseError("paymentConfigs.update", error);
        return String(d.id);
      }

      const { data, error } = await client
        .from("payment_configs")
        .insert(payload)
        .select("id")
        .single();
      if (error) throwMappedSupabaseError("paymentConfigs.insert", error);
      return (data as { id: string }).id;
    },
  };
}
