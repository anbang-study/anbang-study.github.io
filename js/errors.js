const BY_CODE = {
  23505: '이미 올렸어요. 새로고침해서 확인해 주세요',
  23503: '연결된 글이 있어서 지울 수 없어요',
  23514: '넣을 수 없는 값이에요',
  42501: '권한이 없어요',
  user_already_exists: '이미 신청한 이메일이에요. 로그인해 보세요',
  invalid_credentials: '이메일이나 비밀번호가 맞지 않아요',
  weak_password: '비밀번호는 6자 이상으로 정해 주세요',
  same_password: '지금 쓰는 비밀번호와 달라야 해요',
  signup_disabled: '지금은 새 가입을 받지 않아요',
  email_address_invalid: '이메일 주소를 확인해 주세요',
  validation_failed: '이메일 주소를 확인해 주세요',
  over_request_rate_limit: '너무 여러 번 시도했어요. 잠시 뒤에 다시 해 주세요',
};
export function explain(error) {
  const known = BY_CODE[error.code];
  if (known) return new Error(known);
  if (/fetch|network/i.test(error.message)) return new Error('인터넷 연결을 확인하고 다시 해 주세요');
  return new Error(error.message);
}
