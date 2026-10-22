const ductWithoutRobotQuestion =
    'O serviço foi realizado sem utilização do robô?';

bool isWithoutRobotQuestion(String label) {
  final normalized = label.toLowerCase();
  return normalized.contains('sem utiliza') && normalized.contains('rob');
}

bool isRobotUseQuestion(String label) {
  final normalized = label.toLowerCase();
  return isWithoutRobotQuestion(label) ||
      (normalized.contains('limpeza') && normalized.contains('rob'));
}

bool robotEvidenceRequired(String label, Object? value) =>
    isRobotUseQuestion(label) &&
    (isWithoutRobotQuestion(label) ? value == false : value == true);

bool robotWasUsedInAnswers(Iterable<Map> answers) => answers.any(
  (answer) =>
      robotEvidenceRequired(answer['label']?.toString() ?? '', answer['value']),
);
