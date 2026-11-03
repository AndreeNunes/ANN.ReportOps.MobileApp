import React, { useEffect, useRef, useState } from 'react';
import { View, TextInput as RNTextInput, Text, TouchableOpacity } from 'react-native';
import { styles } from './styles';
import { Ionicons } from '@expo/vector-icons';
import { useKeyboardAwareForm } from '../KeyboardAwareForm';

const TextInput = ({
  label,
  placeholder,
  value,
  onChangeText,
  hint,
  secureTextEntry = false,
  keyboardType = 'default',
  autoCapitalize = 'none',
  disabled = false,
  editable = true,
  leftIcon,
  rightIcon,
  onRightIconPress,
  multiline = false,
  numberOfLines = 1,
  height = 60,
  style,
  inputRef,
  nextInputRef,
  onFocus,
  onBlur,
  onSubmitEditing,
  returnKeyType,
  blurOnSubmit,
  submitBehavior,
  ...props
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const nativeInputRef = useRef(null);
  const keyboardAwareForm = useKeyboardAwareForm();
  const isEditable = !disabled && editable;

  useEffect(() => {
    if (!isEditable || !keyboardAwareForm?.registerInput) return undefined;
    return keyboardAwareForm.registerInput(nativeInputRef);
  }, [isEditable, keyboardAwareForm?.registerInput]);

  const setInputRef = (node) => {
    nativeInputRef.current = node;

    if (typeof inputRef === 'function') {
      inputRef(node);
    } else if (inputRef) {
      inputRef.current = node;
    }
  };

  const handleFocus = (event) => {
    setIsFocused(true);
    keyboardAwareForm?.scrollToFocusedInput?.(nativeInputRef);
    onFocus?.(event);
  };

  const handleBlur = (event) => {
    setIsFocused(false);
    onBlur?.(event);
  };

  const hasNextInput = !multiline && (
    !!nextInputRef?.current?.focus
    || !!keyboardAwareForm?.hasNextInput?.(nativeInputRef)
  );

  const handleSubmitEditing = (event) => {
    if (!multiline && nextInputRef?.current?.focus) {
      nextInputRef.current.focus();
      return;
    }

    if (!multiline && keyboardAwareForm?.focusNextInput?.(nativeInputRef)) {
      return;
    }

    onSubmitEditing?.(event);
  };

  const togglePasswordVisibility = () => {
    setIsPasswordVisible(!isPasswordVisible);
  };

  const getInputStyle = () => {
    let inputStyle = [styles.input];

    if (multiline) {
      inputStyle.push(styles.inputMultiline);
    }
    
    if (isFocused) {
      inputStyle.push(styles.inputFocused);
    }
    
    if (disabled) {
      inputStyle.push(styles.inputDisabled);
    }
    
    if (style) {
      inputStyle.push(style);
    }
    
    return inputStyle;
  };

  const getLabelStyle = () => {
    let labelStyle = [styles.label];
    
    if (isFocused || value) {
      labelStyle.push(styles.labelFocused);
    }
    
    return labelStyle;
  };

  return (
    <>
      {label && (
        <Text style={getLabelStyle()}>
          {label}
        </Text>
      )}
      
      <View style={styles.inputContainer}>
        {leftIcon && (
          <View style={styles.leftIconContainer}>
            {leftIcon}
          </View>
        )}
        
        <RNTextInput
          ref={setInputRef}
          style={getInputStyle()}
          placeholder={placeholder}
          placeholderTextColor="#9CA3AF"
          value={value}
          onChangeText={onChangeText}
          onFocus={handleFocus}
          onBlur={handleBlur}
          secureTextEntry={secureTextEntry && !isPasswordVisible}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          editable={isEditable}
          multiline={multiline}
          numberOfLines={numberOfLines}
          returnKeyType={returnKeyType || (hasNextInput ? 'next' : undefined)}
          blurOnSubmit={blurOnSubmit ?? (multiline ? undefined : !hasNextInput)}
          submitBehavior={submitBehavior || (hasNextInput ? 'submit' : undefined)}
          onSubmitEditing={handleSubmitEditing}
          {...props}
        />
        
        {secureTextEntry && (
          <TouchableOpacity
            style={styles.rightIconContainer}
            onPress={togglePasswordVisibility}
            activeOpacity={0.7}
          >
            <Ionicons
              name={isPasswordVisible ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color="#374151"
            />
          </TouchableOpacity>
        )}
        
        {rightIcon && !secureTextEntry && (
          <TouchableOpacity
            style={styles.rightIconContainer}
            onPress={onRightIconPress}
            activeOpacity={0.7}
          >
            {rightIcon}
          </TouchableOpacity>
        )}
      </View>
      
      {hint ? (
        <Text style={styles.hint}>
          {hint}
        </Text>
      ) : null}
    </>
  );
};

export default TextInput;
