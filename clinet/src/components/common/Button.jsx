const Button = ({
  children,
  type = 'button',
  variant = 'primary',
  disabled = false,
  onClick,
  className = '',
  style = {},
}) => {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`synq-btn synq-btn-${variant} ${className}`.trim()}
      style={style}
    >
      {children}
    </button>
  );
};

export default Button;