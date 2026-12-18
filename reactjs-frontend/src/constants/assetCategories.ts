/**
 * Asset categories.
 *
 * `value` is what gets stored on the Asset record, so these strings must stay in
 * sync with existing data — changing a value silently orphans older assets from
 * both the form and the category filter.
 */
export interface AssetCategory {
    value: string;
    label: string;
}

export const ASSET_CATEGORIES: AssetCategory[] = [
    { value: 'instrument and equipment', label: 'Instrument and Equipment' },
    { value: 'building advance', label: 'Building Advance' },
    { value: 'machinery', label: 'Machinery' },
    { value: 'infrastructure', label: 'Infrastructure' },
];
