"""Verify discord.py's actual packet encryption on the patched voice runtime.

No socket, Discord login, microphone or production key is used.
"""
import importlib.metadata
import unittest

import discord.voice_client as voice
import davey
import nacl.exceptions
import nacl.secret


class PacketState:
    secret_key = list(range(32))
    _incr_nonce = 0
    checked_add = voice.VoiceClient.checked_add


class VoiceCryptoRuntime(unittest.TestCase):
    def test_patched_runtime_and_dave_remain_available(self):
        version = tuple(map(int, importlib.metadata.version('PyNaCl').split('.')[:3]))
        self.assertGreaterEqual(version, (1, 6, 2))
        self.assertTrue(voice.has_nacl)
        self.assertIsNotNone(davey)

    def test_real_aead_packet_roundtrip_rejects_header_and_payload_tampering(self):
        state = PacketState()
        header = b'\x80\x78' + bytes(range(10))
        plaintext = b'Synthetic opus bytes; no actual voice'
        packet = voice.VoiceClient._encrypt_aead_xchacha20_poly1305_rtpsize(state, header, plaintext)
        nonce = packet[-4:] + bytes(20)
        cipher = nacl.secret.Aead(bytes(state.secret_key))
        self.assertEqual(packet[:12], header)
        self.assertEqual(cipher.decrypt(packet[12:-4], header, nonce), plaintext)
        self.assertEqual(state._incr_nonce, 1)
        with self.assertRaises(nacl.exceptions.CryptoError):
            cipher.decrypt(packet[12:-4], bytes(12), nonce)
        with self.assertRaises(nacl.exceptions.CryptoError):
            cipher.decrypt(bytes([packet[12] ^ 1]) + packet[13:-4], header, nonce)

    def test_legacy_packet_modes_keep_authenticated_roundtrips(self):
        header, plaintext = bytes(range(12)), b'Synthetic opus bytes'
        for mode in ('xsalsa20_poly1305', 'xsalsa20_poly1305_suffix', 'xsalsa20_poly1305_lite'):
            with self.subTest(mode=mode):
                state = PacketState()
                packet = getattr(voice.VoiceClient, '_encrypt_' + mode)(state, header, plaintext)
                if mode.endswith('_suffix'):
                    payload, nonce = packet[12:-24], packet[-24:]
                elif mode.endswith('_lite'):
                    payload, nonce = packet[12:-4], packet[-4:] + bytes(20)
                else:
                    payload, nonce = packet[12:], header + bytes(12)
                box = nacl.secret.SecretBox(bytes(state.secret_key))
                self.assertEqual(box.decrypt(payload, nonce), plaintext)


if __name__ == '__main__':
    unittest.main()
