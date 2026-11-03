import React, { useEffect, useRef } from 'react';
import { View, Text } from 'react-native';
import MaskInput, { createNumberMask } from 'react-native-mask-input';
import { styles } from './styles';
import { useKeyboardAwareForm } from '../KeyboardAwareForm';

export default function MaskedInput({
  label,
  placeholder,
  value,
  onChangeText,
  onChangeRaw,
  pattern,
  mask,
  useNumberMask = false,
  numberOptions = {
    prefix: [],
    delimiter: '.',
    separator: ',',
    precision: 0,
  },
  keyboardType = 'default',
  editable = true,
  inputRef,
  nextInputRef,
  onFocus,
  onSubmitEditing,
  returnKeyType,
  blurOnSubmit,
  submitBehavior,
  hint,
  style,
  inputStyle,
  suffixText,
  suffixContainerStyle,
  suffixTextStyle,
  ...props
}) {
  const nativeInputRef = useRef(null);
  const keyboardAwareForm = useKeyboardAwareForm();

  useEffect(() => {
    if (!editable || !keyboardAwareForm?.registerInput) return undefined;
    return keyboardAwareForm.registerInput(nativeInputRef);
  }, [editable, keyboardAwareForm?.registerInput]);

  const setInputRef = (node) => {
    nativeInputRef.current = node;

    if (typeof inputRef === 'function') {
      inputRef(node);
    } else if (inputRef) {
      inputRef.current = node;
    }
  };

  const hasNextInput = !!nextInputRef?.current?.focus
    || !!keyboardAwareForm?.hasNextInput?.(nativeInputRef);

  const handleFocus = (event) => {
    keyboardAwareForm?.scrollToFocusedInput?.(nativeInputRef);
    onFocus?.(event);
  };

  const handleSubmitEditing = (event) => {
    if (nextInputRef?.current?.focus) {
      nextInputRef.current.focus();
      return;
    }

    if (keyboardAwareForm?.focusNextInput?.(nativeInputRef)) {
      return;
    }

    onSubmitEditing?.(event);
  };

  const buildMask = (pat) => {
    if (!pat) return undefined;
    const arr = [];
    for (let i = 0; i < pat.length; i++) {
      const ch = pat[i];
      arr.push(ch === '#' ? /\d/ : ch);
    }
    return arr;
  };

  let effectiveMask = undefined;
  
  if (mask) {
    effectiveMask = mask;
  } else if (useNumberMask) {
    effectiveMask = createNumberMask(numberOptions);
  } else {
    effectiveMask = buildMask(pattern);
  }

  return (
    <>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputContainer, style]}>
        <MaskInput
          ref={setInputRef}
          value={value}
          onChangeText={(masked, unmasked) => {
            onChangeText && onChangeText(masked);
            onChangeRaw && onChangeRaw(unmasked);
          }}
          placeholder={placeholder}
          placeholderTextColor="#9CA3AF"
          mask={effectiveMask}
          keyboardType={keyboardType}
          editable={editable}
          returnKeyType={returnKeyType || (hasNextInput ? 'next' : undefined)}
          blurOnSubmit={blurOnSubmit ?? !hasNextInput}
          submitBehavior={submitBehavior || (hasNextInput ? 'submit' : undefined)}
          onFocus={handleFocus}
          onSubmitEditing={handleSubmitEditing}
          style={[styles.input, suffixText ? styles.inputWithSuffix : null, inputStyle]}
          {...props}
        />
        {suffixText ? (
          <View pointerEvents="none" style={[styles.suffixContainer, suffixContainerStyle]}>
            <Text style={[styles.suffixText, suffixTextStyle]}>{suffixText}</Text>
          </View>
        ) : null}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </>
  );
}
