export type SettingValueType = 'boolean' | 'number' | 'string';

export interface SettingFieldOption {
  value: string | number | boolean;
  label: string;
  description?: string;
}

export interface SettingFieldMeta {
  label: string;
  description?: string;
  control?: 'toggle' | 'select' | 'number' | 'text';
  valueType?: SettingValueType;
  options?: readonly SettingFieldOption[] | SettingFieldOption[];
  min?: number;
  max?: number;
  maxLength?: number;
  step?: number;
  unit?: string;
  group?: string;
}

export interface SettingsFileMeta {
  title?: string;
  fields: Record<string, SettingFieldMeta>;
  order?: string[];
  groupOrder?: string[];
}

// Generated fallback descriptions are authored in OpenHD/settings/catalog.json.
import { CAMERA_TYPES, LEGACY_SETTINGS_METADATA } from './settings-catalog';
export const CAMERA_TYPE_OPTIONS = CAMERA_TYPES;
export const SETTINGS_METADATA = LEGACY_SETTINGS_METADATA as unknown as Record<string, SettingsFileMeta>;
