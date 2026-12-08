import { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext(null);

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState(() => localStorage.getItem('synq_theme') || 'light');
  const [autoMoodEnabled, setAutoMoodEnabled] = useState(() => {
    const saved = localStorage.getItem('synq_auto_mood');
    return saved === null ? true : saved === 'true';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('synq_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const toggleAutoMood = () => {
    setAutoMoodEnabled((prev) => {
      const nextVal = !prev;
      localStorage.setItem('synq_auto_mood', String(nextVal));
      return nextVal;
    });
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        toggleTheme,
        autoMoodEnabled,
        toggleAutoMood,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);