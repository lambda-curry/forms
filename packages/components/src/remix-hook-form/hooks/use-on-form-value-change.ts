import { useEffect, useRef } from 'react';
import {
  useFormContext,
  type FieldPath,
  type FieldValues,
  type PathValue,
  type UseFormReturn,
  type WatchObserver,
} from 'react-hook-form';

/**
 * Minimal interface for form methods required by useOnFormValueChange.
 * This helps avoid type conflicts between react-hook-form and remix-hook-form.
 */
export interface WatchableFormMethods<TFieldValues extends FieldValues = FieldValues> {
  watch: UseFormReturn<TFieldValues>['watch'];
  getValues: UseFormReturn<TFieldValues>['getValues'];
}

export interface UseOnFormValueChangeOptions<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> {
  /**
   * The name of the form field to watch
   */
  name: TName;
  /**
   * Callback function that runs when the field value changes.
   * Not called when a notification leaves the value unchanged (compared with `Object.is`).
   * @param value - The new value of the watched field
   * @param prevValue - The previous value of the watched field
   */
  onChange: (value: PathValue<TFieldValues, TName>, prevValue: PathValue<TFieldValues, TName>) => void;
  /**
   * Optional form methods if not using RemixFormProvider context
   */
  methods?: WatchableFormMethods<TFieldValues>;
  /**
   * Whether the hook is enabled (default: true)
   */
  enabled?: boolean;
}

/**
 * A hook that watches a specific form field and executes a callback when its value changes.
 * This is useful for creating reactive form behaviors where one field's value affects another field.
 *
 * @example
 * ```tsx
 * // Make a discount field appear when order total exceeds $100
 * useOnFormValueChange({
 *   name: 'orderTotal',
 *   onChange: (value) => {
 *     if (value > 100) {
 *       methods.setValue('discountCode', '');
 *     }
 *   }
 * });
 * ```
 *
 * @example
 * ```tsx
 * // Update a full name field when first or last name changes
 * useOnFormValueChange({
 *   name: 'firstName',
 *   onChange: (value) => {
 *     const lastName = methods.getValues('lastName');
 *     methods.setValue('fullName', `${value} ${lastName}`);
 *   }
 * });
 * ```
 */
export const useOnFormValueChange = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(
  options: UseOnFormValueChangeOptions<TFieldValues, TName>,
) => {
  const { name, onChange, methods: providedMethods, enabled = true } = options;

  // Use provided methods or fall back to context.
  // We use useFormContext from react-hook-form instead of useRemixFormContext from remix-hook-form
  // because useRemixFormContext crashes if it's called outside of a provider.
  const contextMethods = useFormContext<TFieldValues>();
  const formMethods = (providedMethods || contextMethods) as WatchableFormMethods<TFieldValues> | null;

  // `methods` from useRemixForm is a new object on every render, but watch and getValues are stable.
  // Subscribing on those (and reading onChange through a ref) keeps one subscription alive across
  // renders, so the tracked previous value survives a render that happens before RHF notifies
  // (e.g. useFieldArray's append).
  const watch = formMethods?.watch;
  const getValues = formMethods?.getValues;
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    // Early return if no form methods are available or hook is disabled
    if (!enabled || !watch || !getValues) return;

    // Track the previous value ourselves: inside a watch callback the form state already holds the
    // new value, so getValues(name) cannot provide it. Seeding here also resets it when `name` changes.
    let prevValue = getValues(name);

    // Subscribe to the field value changes
    const subscription = watch(((_value, { name: changedFieldName }) => {
      const currentValue = getValues(name);
      const previousValue = prevValue;

      // Update tracking on every notification (reset() fires without a field name), and before
      // onChange: a setValue on this field inside onChange re-enters this callback synchronously.
      prevValue = currentValue;

      // Only trigger onChange if the watched field changed. RHF notifies twice for a setValue on a
      // controlled field, so skip notifications that leave the value as it was.
      if (changedFieldName === name && !Object.is(currentValue, previousValue)) {
        onChangeRef.current(currentValue, previousValue);
      }
    }) as WatchObserver<TFieldValues>);

    // Cleanup subscription on unmount
    return () => subscription.unsubscribe();
  }, [name, enabled, watch, getValues]);
};
