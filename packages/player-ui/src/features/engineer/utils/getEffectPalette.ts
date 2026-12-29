import { SystemEffectCategory } from 'common-data/features/ships/types/SystemEffectDefinition';

export function getEffectPalette(category: SystemEffectCategory): 'good' | 'grey' | 'danger' {
    if (category === SystemEffectCategory.Neutral) {
        return 'grey';
    }
    return category === SystemEffectCategory.Positive ? 'good' : 'danger';
}
