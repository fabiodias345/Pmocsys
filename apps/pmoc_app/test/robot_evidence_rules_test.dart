import 'package:flutter_test/flutter_test.dart';
import 'package:pmoc_app/services/robot_evidence_rules.dart';

void main() {
  test('sim dispensa robo e nao exige link', () {
    expect(robotEvidenceRequired(ductWithoutRobotQuestion, true), isFalse);
    expect(robotEvidenceRequired(ductWithoutRobotQuestion, false), isTrue);
    expect(robotEvidenceRequired(ductWithoutRobotQuestion, null), isFalse);
  });

  test('preserva o significado das respostas antigas da fila offline', () {
    const label = 'Limpeza mecânica com robô realizada?';
    expect(robotEvidenceRequired(label, true), isTrue);
    expect(robotEvidenceRequired(label, false), isFalse);
    expect(
      robotWasUsedInAnswers([
        {'label': ductWithoutRobotQuestion, 'value': false},
      ]),
      isTrue,
    );
    expect(robotEvidenceRequired('Dutos limpos?', false), isFalse);
  });
}
