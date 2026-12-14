export interface ProvisionedRow {
  floor: string;
  outcome: string;
  kind: 'created' | 'exists' | 'refused';
}
