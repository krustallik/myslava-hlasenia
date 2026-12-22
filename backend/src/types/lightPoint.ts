export interface LightPointRow {
  id: number;
  inventory_number: string;
  latitude: string;
  longitude: string;
  updated_at: Date;
}

export interface CreateLightPointInput {
  inventory_number: string;
  latitude: number;
  longitude: number;
}

/** `updated_at` is the time the operator saw: it reveals a change somebody else made meanwhile. */
export type UpdateLightPointInput = Partial<CreateLightPointInput> & { updated_at?: string };
