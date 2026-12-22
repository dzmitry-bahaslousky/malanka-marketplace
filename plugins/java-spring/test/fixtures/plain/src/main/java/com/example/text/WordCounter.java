package com.example.text;

public class WordCounter {
    public int count(String s) {
        if (s == null) return 0;
        return s.trim().isEmpty() ? 0 : s.trim().split("\\s+").length;
    }
}
