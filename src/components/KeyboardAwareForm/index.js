import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';

const KEYBOARD_GAP = 16;
const ANDROID_KEYBOARD_TOP_ADJUSTMENT = 56;
const KeyboardAwareFormContext = createContext(null);

export const useKeyboardAwareForm = () => useContext(KeyboardAwareFormContext);

export default function KeyboardAwareForm({
  children,
  behavior = Platform.OS === 'ios' ? 'padding' : 'height',
  contentContainerStyle,
  keyboardVerticalOffset = 0,
  style,
  onScroll,
  ...scrollViewProps
}) {
  const scrollRef = useRef(null);
  const scrollOffsetRef = useRef(0);
  const inputRefs = useRef([]);
  const focusedInputRef = useRef(null);
  const [, setInputVersion] = useState(0);
  const [keyboardFrame, setKeyboardFrame] = useState(null);
  const keyboardHeight = keyboardFrame?.height || 0;

  const registerInput = useCallback((inputRef) => {
    if (!inputRefs.current.includes(inputRef)) {
      inputRefs.current.push(inputRef);
      setInputVersion((version) => version + 1);
    }

    return () => {
      const index = inputRefs.current.indexOf(inputRef);
      if (index >= 0) {
        inputRefs.current.splice(index, 1);
        setInputVersion((version) => version + 1);
      }
    };
  }, []);

  const hasNextInput = useCallback((inputRef) => {
    const index = inputRefs.current.indexOf(inputRef);
    return inputRefs.current.slice(index + 1).some((candidate) => candidate?.current?.focus);
  }, []);

  const focusNextInput = useCallback((inputRef) => {
    const index = inputRefs.current.indexOf(inputRef);
    const nextInput = inputRefs.current.slice(index + 1)
      .find((candidate) => candidate?.current?.focus);

    if (!nextInput) return false;

    nextInput.current.focus();
    return true;
  }, []);

  const scrollToInput = useCallback((inputRef) => {
    const input = inputRef?.current;
    const scrollView = scrollRef.current;
    const keyboardTop = keyboardFrame?.screenY
      ? keyboardFrame.screenY - (Platform.OS === 'android' ? ANDROID_KEYBOARD_TOP_ADJUSTMENT : 0)
      : 0;

    if (!input?.measureInWindow || !scrollView || !keyboardTop) return;

    requestAnimationFrame(() => {
      input.measureInWindow((_x, y, _width, height) => {
        const overflow = y + height - (keyboardTop - KEYBOARD_GAP);

        if (overflow > 0) {
          scrollView.scrollTo({
            y: Math.max(0, scrollOffsetRef.current + overflow),
            animated: true,
          });
        }
      });
    });
  }, [keyboardFrame?.screenY]);

  const scrollToFocusedInput = useCallback((inputRef) => {
    focusedInputRef.current = inputRef;
    scrollToInput(inputRef);
  }, [scrollToInput]);

  const handleScroll = useCallback((event) => {
    scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
    onScroll?.(event);
  }, [onScroll]);

  useEffect(() => {
    const showSubscription = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardFrame(event.endCoordinates);
    });
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardFrame(null);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!keyboardFrame || !focusedInputRef.current) return undefined;

    const timeoutId = setTimeout(() => {
      scrollToInput(focusedInputRef.current);
    }, 50);

    return () => clearTimeout(timeoutId);
  }, [keyboardFrame, scrollToInput]);

  const baseContentStyle = StyleSheet.flatten(contentContainerStyle) || {};
  const keyboardContentStyle = keyboardHeight
    ? { paddingBottom: (baseContentStyle.paddingBottom || 0) + keyboardHeight + KEYBOARD_GAP }
    : null;

  const value = useMemo(() => ({
    registerInput,
    hasNextInput,
    focusNextInput,
    scrollToFocusedInput,
  }), [hasNextInput, focusNextInput, registerInput, scrollToFocusedInput, inputRefs.current.length]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={behavior}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      <KeyboardAwareFormContext.Provider value={value}>
        <ScrollView
          ref={scrollRef}
          style={style}
          contentContainerStyle={[contentContainerStyle, keyboardContentStyle]}
          keyboardShouldPersistTaps="handled"
          {...scrollViewProps}
          onScroll={handleScroll}
          scrollEventThrottle={scrollViewProps.scrollEventThrottle ?? 16}
        >
          {children}
        </ScrollView>
      </KeyboardAwareFormContext.Provider>
    </KeyboardAvoidingView>
  );
}
