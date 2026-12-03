export const ROOM_PREFIX = {
  SESSION: "session",
  PARTICIPANT: "participant",
  EXAM: "exam",
  USER: "user",
};

export function sessionRoom(sessionId) {
  return `${ROOM_PREFIX.SESSION}:${sessionId}`;
}

export function participantRoom(attemptId) {
  return `${ROOM_PREFIX.PARTICIPANT}:${attemptId}`;
}

export function examRoom(examId) {
  return `${ROOM_PREFIX.EXAM}:${examId}`;
}

export function userRoom(userId) {
  return `${ROOM_PREFIX.USER}:${userId}`;
}
