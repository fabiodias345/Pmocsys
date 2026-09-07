import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../services/api_client.dart';
import '../../services/team_photo_storage.dart';

class TeamMember {
  const TeamMember({
    required this.name,
    required this.role,
    required this.registered,
  });

  final String name;
  final String role;
  final bool registered;
}

const demoTeam = <TeamMember>[
  TeamMember(name: 'Carlos Silva', role: 'Técnico', registered: true),
  TeamMember(name: 'Ana Souza', role: 'Auxiliar', registered: false),
];

class TeamPage extends StatefulWidget {
  const TeamPage({super.key, this.api, this.session, this.remote = false});

  final ApiClient? api;
  final ApiSession? session;
  final bool remote;

  @override
  State<TeamPage> createState() => _TeamPageState();
}

class _TeamPageState extends State<TeamPage> {
  final _picker = ImagePicker();
  final _storage = const TeamPhotoStorage();
  final _photos = <String, StoredTeamPhoto>{};
  bool _loading = true;
  ProfileStatus? _profile;

  List<TeamMember> get _members {
    if (!widget.remote) return demoTeam;
    final techName = widget.session?.technicianName ?? 'Técnico';
    return [
      TeamMember(
        name: techName,
        role: 'Técnico',
        registered: _profile?.complete ?? false,
      ),
    ];
  }

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    if (widget.remote) {
      final token = widget.session?.token;
      if (token != null) {
        try {
          final profile = await widget.api!.fetchProfileStatus(token: token);
          _profile = profile;
        } catch (_) {
          // Sem perfil remoto, mantém o fluxo local.
        }
      }
    }
    for (final member in _members) {
      final record = await _storage.read(member.name);
      if (record != null) _photos[member.name] = record;
    }
    if (mounted) setState(() => _loading = false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Equipe do serviço')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
              children: [
                const _AuditNotice(),
                if (_profile != null && !_profile!.complete) ...[
                  const SizedBox(height: 14),
                  _ProfileWarning(missing: _profile!.missing),
                ],
                const SizedBox(height: 20),
                Text(
                  'Identificação da equipe',
                  style: Theme.of(
                    context,
                  ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Registre a foto no primeiro serviço. Se houver substituição, fotografe somente o novo integrante.',
                ),
                const SizedBox(height: 16),
                for (final member in _members) ...[
                  _MemberCard(
                    member: member,
                    record: _photos[member.name],
                    onCapture: () => _capture(member),
                  ),
                  const SizedBox(height: 12),
                ],
              ],
            ),
    );
  }

  Future<void> _capture(TeamMember member) async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (context) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.camera_alt_outlined),
              title: const Text('Usar câmera'),
              onTap: () => Navigator.pop(context, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Escolher da galeria'),
              onTap: () => Navigator.pop(context, ImageSource.gallery),
            ),
          ],
        ),
      ),
    );
    if (source == null) return;

    final photo = await _picker.pickImage(source: source, imageQuality: 80);
    if (!mounted || photo == null) return;
    final bytes = await photo.readAsBytes();
    final record = StoredTeamPhoto(bytes: bytes, capturedAt: DateTime.now());
    await _storage.save(member.name, record.bytes, record.capturedAt);

    // No modo remoto, envia a foto do técnico para o cadastro (identificação).
    if (widget.remote && widget.session != null) {
      try {
        final mimeType = (photo.mimeType == null || photo.mimeType!.isEmpty)
            ? 'image/jpeg'
            : photo.mimeType!;
        await widget.api!.uploadProfilePhoto(
          bytes: bytes,
          mimeType: mimeType,
          token: widget.session!.token,
        );
        final profile = await widget.api!.fetchProfileStatus(
          token: widget.session!.token,
        );
        if (mounted) _profile = profile;
      } catch (error) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                'Foto salva no aparelho, mas o envio falhou: $error',
              ),
            ),
          );
        }
      }
    }

    if (!mounted) return;
    setState(() => _photos[member.name] = record);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Foto de ${member.name} salva localmente.')),
    );
  }
}

class _ProfileWarning extends StatelessWidget {
  const _ProfileWarning({required this.missing});

  final List<String> missing;

  @override
  Widget build(BuildContext context) {
    final labels = <String, String>{
      'phone': 'telefone',
      'photo': 'foto de identificação',
      'email': 'e-mail',
    };
    final items = missing.map((m) => labels[m] ?? m).join(', ');
    return Card(
      color: Theme.of(context).colorScheme.errorContainer,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            const Icon(Icons.warning_amber_outlined),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Cadastro incompleto: falta $items. Atualize com a supervisão ou registre a foto abaixo.',
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AuditNotice extends StatelessWidget {
  const _AuditNotice();

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Card(
      color: colors.secondaryContainer,
      child: const Padding(
        padding: EdgeInsets.all(14),
        child: Row(
          children: [
            Icon(Icons.verified_user_outlined),
            SizedBox(width: 10),
            Expanded(
              child: Text(
                'A identificação será vinculada ao serviço e ao integrante da equipe.',
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MemberCard extends StatelessWidget {
  const _MemberCard({
    required this.member,
    required this.record,
    required this.onCapture,
  });

  final TeamMember member;
  final StoredTeamPhoto? record;
  final VoidCallback onCapture;

  @override
  Widget build(BuildContext context) {
    final registered = record != null || member.registered;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            _MemberAvatar(record: record, name: member.name),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    member.name,
                    style: const TextStyle(fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 3),
                  Text(member.role),
                  const SizedBox(height: 8),
                  Text(
                    registered
                        ? (record == null
                              ? 'Foto já cadastrada'
                              : 'Foto salva neste aparelho')
                        : 'Foto pendente',
                    style: TextStyle(
                      color: registered
                          ? Colors.green.shade700
                          : Colors.orange.shade800,
                      fontWeight: FontWeight.w700,
                      fontSize: 12,
                    ),
                  ),
                  if (record != null) ...[
                    const SizedBox(height: 3),
                    Text(
                      'Capturada em ${_formatDate(record!.capturedAt)}',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ],
              ),
            ),
            IconButton(
              onPressed: onCapture,
              icon: Icon(
                registered ? Icons.refresh : Icons.camera_alt_outlined,
              ),
              tooltip: registered ? 'Atualizar foto' : 'Registrar foto',
            ),
          ],
        ),
      ),
    );
  }
}

class _MemberAvatar extends StatelessWidget {
  const _MemberAvatar({required this.record, required this.name});

  final StoredTeamPhoto? record;
  final String name;

  @override
  Widget build(BuildContext context) {
    if (record != null) {
      return CircleAvatar(
        radius: 30,
        backgroundImage: MemoryImage(record!.bytes),
      );
    }
    return CircleAvatar(radius: 30, child: Text(name.substring(0, 1)));
  }
}

String _formatDate(DateTime date) =>
    '${date.day.toString().padLeft(2, '0')}/${date.month.toString().padLeft(2, '0')}/${date.year} ${date.hour.toString().padLeft(2, '0')}:${date.minute.toString().padLeft(2, '0')}';