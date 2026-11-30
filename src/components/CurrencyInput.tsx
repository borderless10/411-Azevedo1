/**
 * Input com máscara de moeda (símbolo da preferência do usuário)
 */

import React, { useEffect, useState } from "react";
import { View, Text, TextInput, StyleSheet, ViewStyle, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  DECIMAL_INPUT_KEYBOARD,
  formatCurrencyWithoutSymbol,
  getCurrencySymbol,
  getCurrencyZeroPlaceholder,
  parseCurrency,
  sanitizeDecimalInput,
} from "../utils/currencyUtils";

interface CurrencyInputProps {
  label: string;
  value: number;
  onChangeValue: (value: number) => void;
  error?: string;
  placeholder?: string;
  editable?: boolean;
  icon?: string;
  style?: ViewStyle;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  label,
  value,
  onChangeValue,
  error,
  placeholder,
  editable = true,
  icon = "cash",
  style,
}) => {
  const currencySymbol = getCurrencySymbol();
  const resolvedPlaceholder = placeholder || getCurrencyZeroPlaceholder();
  const [displayValue, setDisplayValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (isFocused) return;
    setDisplayValue(value > 0 ? formatCurrencyWithoutSymbol(value) : "");
  }, [value, isFocused]);

  const handleChangeText = (text: string) => {
    if (!text.trim()) {
      setDisplayValue("");
      onChangeValue(0);
      return;
    }

    const sanitized = sanitizeDecimalInput(text);
    const numericValue = parseCurrency(sanitized);
    setDisplayValue(sanitized);
    onChangeValue(numericValue);
  };

  const handleFocus = () => {
    setIsFocused(true);
    if (value > 0) {
      setDisplayValue(formatCurrencyWithoutSymbol(value));
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const numericValue = parseCurrency(displayValue);
    setDisplayValue(
      numericValue > 0 ? formatCurrencyWithoutSymbol(numericValue) : "",
    );
    onChangeValue(numericValue);
  };

  const applyPastedText = (raw: string) => {
    const sanitized = sanitizeDecimalInput(raw.replace(/[^\d.,]/g, ""));
    const numericValue = parseCurrency(sanitized);
    setDisplayValue(sanitized);
    onChangeValue(numericValue);
  };

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.label}>
        <Ionicons name={icon as any} size={16} color="#B900FF" /> {label}
      </Text>

      <View
        style={[
          styles.inputWrapper,
          error ? styles.inputWrapperError : null,
          !editable ? styles.inputWrapperDisabled : null,
        ]}
      >
        <Text style={styles.currencySymbol}>{currencySymbol}</Text>
        <TextInput
          style={styles.input}
          placeholder={resolvedPlaceholder}
          placeholderTextColor="#6b6480"
          value={displayValue}
          onChangeText={handleChangeText}
          onFocus={handleFocus}
          onBlur={handleBlur}
          keyboardType={DECIMAL_INPUT_KEYBOARD}
          editable={editable}
          {...(Platform.OS === "web"
            ? {
                onPaste: (event: any) => {
                  const text = event?.nativeEvent?.text || "";
                  if (text) {
                    applyPastedText(text);
                    event.preventDefault?.();
                  }
                },
              }
            : {})}
        />
        {error ? (
          <Ionicons
            name="close-circle"
            size={20}
            color="#FF008A"
            style={styles.icon}
          />
        ) : value > 0 ? (
          <Ionicons
            name="checkmark-circle"
            size={20}
            color="#B900FF"
            style={styles.icon}
          />
        ) : null}
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#fff",
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0e0c14",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#21172D",
    paddingHorizontal: 16,
  },
  inputWrapperError: {
    borderColor: "#FF008A",
    borderWidth: 2,
  },
  inputWrapperDisabled: {
    backgroundColor: "#21172D",
  },
  currencySymbol: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#B900FF",
    marginRight: 8,
  },
  input: {
    flex: 1,
    padding: 16,
    fontSize: 18,
    fontWeight: "600",
    color: "#fff",
  },
  icon: {
    marginLeft: 8,
  },
  errorText: {
    color: "#FF008A",
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
  },
});

export default CurrencyInput;
