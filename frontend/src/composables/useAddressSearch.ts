import { onScopeDispose, ref } from 'vue';

import { useToast } from '@/lib/primevue';
import { externalApiService } from '@/services';
import { MIN_SEARCH_INPUT_LENGTH } from '@/utils/constants/application';
import { generalErrorHandler } from '@/utils/utils';

import type { Ref } from 'vue';
import type { GeocoderFeature } from '@/types';

const SEARCH_DEBOUNCE_MS = 500;

/**
 * Returns a debounced, cancellable BC Geocoder address search that ignores out-of-date results.
 */
export function useAddressSearch() {
  // Resolved at setup since searches finish outside it, where PrimeVue's inject fails
  const toast = useToast();
  const suggestions: Ref<GeocoderFeature[]> = ref([]);

  let searchId = 0;
  let timeoutId: ReturnType<typeof setTimeout>;

  const cancel = () => {
    clearTimeout(timeoutId);
    // Invalidate any search still awaiting its response
    searchId++;
  };

  const runSearch = async (input: string, id: number) => {
    try {
      const res = await externalApiService.searchGeocoderAddress({ addressSearch: input });
      if (id !== searchId) return;
      suggestions.value = res?.features ?? [];
    } catch (e) {
      if (id !== searchId) return;
      suggestions.value = [];
      generalErrorHandler(e, undefined, undefined, toast);
    }
  };

  // Cancels too, or a pending search would refill the suggestions just cleared
  const rejectShortInput = (trimmed: string) => {
    if (trimmed.length >= MIN_SEARCH_INPUT_LENGTH) return false;

    cancel();
    suggestions.value = [];
    return true;
  };

  const search = (input: string) => {
    const trimmed = input.trim();
    clearTimeout(timeoutId);
    if (rejectShortInput(trimmed)) return;

    const id = ++searchId;
    timeoutId = setTimeout(() => runSearch(trimmed, id), SEARCH_DEBOUNCE_MS);
  };

  const searchImmediate = async (input: string) => {
    const trimmed = input.trim();
    clearTimeout(timeoutId);
    if (rejectShortInput(trimmed)) return;

    const id = ++searchId;
    await runSearch(trimmed, id);
  };

  onScopeDispose(cancel);

  return {
    cancel,
    search,
    searchImmediate,
    suggestions
  };
}
